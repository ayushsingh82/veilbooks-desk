import { describe, expect, it } from "vitest";
import { generateSealKeys } from "@qorechain/qoreseal";
import { connect, registerEncryptionKey, shieldWarning } from "./qorex";
import { fetchBalanceUqor, fetchKemKey, formatQor, isQorAddress, type Fetcher } from "../lib/chain";
import { openInvoice, sealInvoice, type Invoice } from "../lib/invoice";

const ADDR = "qor10fymynds2l93n07cnhkqqjggmavqzvrk6clclh";
const mockNative = (over: Partial<Record<string, unknown>> = {}) =>
  ({
    isQoreX: true,
    capabilities: ["signAndBroadcast"],
    async enable() { return null; },
    async getKey() { return { bech32Address: ADDR }; },
    async signAndBroadcast(req: { messages: { typeUrl: string }[] }) { return { txHash: "AB12", code: 0, shield: "shielded", _typeUrl: req.messages[0]?.typeUrl }; },
    ...over,
  }) as never;
const json = (body: unknown, ok = true, status = 200): Fetcher => async () => ({ ok, status, json: async () => body });

describe("wallet connect", () => {
  it("returns the address QoreX reports", async () => expect(await connect(mockNative())).toBe(ADDR));
  it("explains a wrong network", async () => {
    await expect(connect(mockNative({ async enable() { throw new Error("unrecognized chain"); } }))).rejects.toThrow(/testnet/);
  });
  it("registers the encryption key through QoreX", async () => {
    const r = await registerEncryptionKey(ADDR, generateSealKeys(), mockNative());
    expect(r.txHash).toBe("AB12");
    expect(r.warning).toBeNull();
  });
  it("reports a failed registration", async () => {
    const n = mockNative({ async signAndBroadcast() { return { txHash: "X", code: 5, shield: "shielded" }; } });
    await expect(registerEncryptionKey(ADDR, generateSealKeys(), n)).rejects.toThrow(/code 5/);
  });
  it("refuses an old QoreX without signAndBroadcast", async () => {
    await expect(registerEncryptionKey(ADDR, generateSealKeys(), mockNative({ capabilities: [] }))).rejects.toThrow(/update QoreX/);
  });
  it("warns when the post-quantum layer was dropped", () => {
    expect(shieldWarning({ shield: "downgraded", txHash: "T" })).toMatch(/without its ML-DSA-87 layer/);
    expect(shieldWarning({ shield: "shielded", txHash: "T" })).toBeNull();
  });
});

describe("chain reads", () => {
  it("reads a balance in uqor", async () => expect(await fetchBalanceUqor(ADDR, json({ balances: [{ denom: "uqor", amount: "1500000000" }] }))).toBe(1_500_000_000n));
  it("an empty account is zero", async () => expect(await fetchBalanceUqor(ADDR, json({ balances: [] }))).toBe(0n));
  it("reports an HTTP error", async () => { await expect(fetchBalanceUqor(ADDR, json({}, false, 500))).rejects.toThrow(/500/); });
  it("an address without a registered key gives undefined", async () => expect(await fetchKemKey(ADDR, json({ found: false, key: null }))).toBeUndefined());
  it("reads a registered key (hex)", async () => {
    const k = generateSealKeys().mlkemPublicKey;
    const hex = Array.from(k, (b) => b.toString(16).padStart(2, "0")).join("");
    expect((await fetchKemKey(ADDR, json({ found: true, key: { public_key: hex } })))?.mlkemPublicKey).toEqual(k);
  });
  it("reads a registered key (base64)", async () => {
    const k = generateSealKeys().mlkemPublicKey;
    const b64 = btoa(String.fromCharCode(...k));
    expect((await fetchKemKey(ADDR, json({ found: true, key: { publicKey: b64 } })))?.mlkemPublicKey).toEqual(k);
  });
  it("rejects a key of the wrong length", async () => { await expect(fetchKemKey(ADDR, json({ found: true, key: { public_key: "abcd" } }))).rejects.toThrow(/length/); });
  it("formats and validates", () => {
    expect(formatQor(1_500_000_000n)).toBe("1,500 QOR");
    expect(isQorAddress(ADDR)).toBe(true);
    expect(isQorAddress("0xabc")).toBe(false);
  });
});

describe("sealing to an on-chain recipient (ML-KEM only)", () => {
  it("works with a key that has no X25519 half", () => {
    const keys = generateSealKeys();
    const inv: Invoice = { id: "w1", payer: "qor1p", payee: ADDR, amountUqor: "5", dueUnix: 1 };
    const sealed = sealInvoice(inv, [{ mlkemPublicKey: keys.mlkemPublicKey }]);
    expect(openInvoice(sealed, keys, "w1").amountUqor).toBe("5");
  });
});

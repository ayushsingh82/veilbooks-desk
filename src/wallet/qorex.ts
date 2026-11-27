/**
 * QoreX wallet connection, through the QoreX integrations kit (@qorechain/qorex-types).
 * QoreX shows the messages, sets the fee and adds the hybrid secp256k1 + ML-DSA-87 signature.
 * Every function takes an optional provider so it can be tested without the extension.
 */
import {
  getQorexNative,
  hasCapability,
  isQorexInstalled,
  qorexSignAndBroadcast,
  type QorexNativeProvider,
  type QorexSignAndBroadcastResult,
} from "@qorechain/qorex-types";
import { buildRegisterKemKeyMessage, type SealKeyPair } from "@qorechain/qoreseal";

export const CHAIN_ID = "qorechain-diana";

type Native = Pick<QorexNativeProvider, "enable" | "getKey" | "signAndBroadcast" | "capabilities">;

export function available(): boolean {
  return isQorexInstalled() && getQorexNative() !== undefined;
}

function nativeOrThrow(native?: Native): Native {
  const n = native ?? getQorexNative();
  if (!n) throw new Error("QoreX is not installed in this browser.");
  return n;
}

export async function connect(native?: Native): Promise<string> {
  const n = nativeOrThrow(native);
  try {
    await n.enable(CHAIN_ID);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (/unsupported chain|unrecognized chain/i.test(msg)) throw new Error("Switch QoreX to the QoreChain testnet (qorechain-diana), then connect again.");
    throw e;
  }
  const key = await n.getKey(CHAIN_ID);
  if (!key.bech32Address) throw new Error("QoreX did not return an address.");
  return key.bech32Address;
}

/** Words for the user when a committed transaction lost its post-quantum layer; null when all is well. */
export function shieldWarning(res: Pick<QorexSignAndBroadcastResult, "shield" | "txHash">): string | null {
  if (res.shield === "shielded" || res.shield === "pending") return null;
  if (res.shield === "downgraded") return `QoreX reports that transaction ${res.txHash} was committed without its ML-DSA-87 layer. Treat this as an alert.`;
  return `QoreX reports the transaction's post-quantum layer as "${String(res.shield)}".`;
}

/** Register the ML-KEM-1024 key so others can seal invoices to this address. The user approves in QoreX. */
export async function registerEncryptionKey(sender: string, keys: Pick<SealKeyPair, "mlkemPublicKey">, native?: Native): Promise<{ txHash: string; warning: string | null }> {
  const n = nativeOrThrow(native);
  if (n.capabilities !== undefined && !hasCapability(n, "signAndBroadcast")) throw new Error("This version of QoreX cannot send transactions for a page yet; update QoreX.");
  const msg = buildRegisterKemKeyMessage({ sender, mlkemPublicKey: keys.mlkemPublicKey });
  const res = await qorexSignAndBroadcast(
    { chainId: CHAIN_ID, messages: [{ typeUrl: msg.typeUrl, value: msg.value }], memo: "Veilbooks Desk: register my encryption key", gasLimit: 300_000 },
    { native: n },
  );
  if (res.code !== 0) throw new Error(`Registration failed (code ${res.code}, tx ${res.txHash})`);
  return { txHash: res.txHash, warning: shieldWarning(res) };
}

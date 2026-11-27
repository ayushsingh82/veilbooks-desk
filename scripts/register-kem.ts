/**
 * Register an ML-KEM-1024 encryption key on the QoreChain testnet and read it back the way Desk does.
 *   npx tsx scripts/register-kem.ts
 * Signs with the testnet operator from OPERATOR_ENV (default: Rail's rollup/.env). The key seed is kept in .kem.json (git-ignored).
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { randomBytes } from "node:crypto";
import { createRdkClient, pqcKeypairFromEnv, signerFromEnv } from "@qorechain/rdk";
import { sealKeysFromSeed } from "@qorechain/qoreseal";
import { fetchKemKey } from "../src/lib/chain";

process.loadEnvFile(resolve(process.env.OPERATOR_ENV ?? "../veilbooks-rail/rollup/.env"));
const REST = "https://api-testnet.qore.host";
const FILE = ".kem.json";

async function main() {
  const rdk = createRdkClient({ network: "testnet" });
  const signer = await signerFromEnv();
  if (!signer) throw new Error("no operator key in the env file");
  const address = (await signer.getAccounts())[0]!.address;

  const seedHex = existsSync(FILE) ? (JSON.parse(readFileSync(FILE, "utf8")) as { seed: string }).seed : randomBytes(32).toString("hex");
  writeFileSync(FILE, JSON.stringify({ seed: seedHex }), { mode: 0o600 });
  const keys = sealKeysFromSeed(Uint8Array.from(Buffer.from(seedHex, "hex")));

  const read = (u: string) => fetch(u.replace(/^\/chain/, REST));
  const before = await fetchKemKey(address, read as never);
  console.log("registered before:", before ? "yes" : "no");

  if (!before) {
    const pqc = await pqcKeypairFromEnv(rdk, address);
    if (!pqc) throw new Error("no post-quantum key: set QORE_MNEMONIC in the env file");
    const tx = await rdk.connectTx(signer, { gasPrice: "0.15uqor", pqcKeypair: pqc.keypair, includePqcPublicKey: pqc.includePqcPublicKey });
    const res = await tx.registerKemKey({ publicKey: keys.mlkemPublicKey });
    console.log("register tx", res.transactionHash, "code", res.code);
  }

  const after = await fetchKemKey(address, read as never);
  const same = after && Buffer.from(after.mlkemPublicKey).equals(Buffer.from(keys.mlkemPublicKey));
  console.log("registered after:", after ? "yes" : "no", "| matches our key:", Boolean(same));
  if (!same) process.exit(1);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});

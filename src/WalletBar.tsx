import { useEffect, useState } from "react";
import { generateSealKeys, sealKeysFromSeed, type SealKeyPair } from "@qorechain/qoreseal";
import { registerEncryptionKey } from "./wallet/qorex";
import { fetchKemKey } from "./lib/chain";
import { useWallet } from "./wallet";

export interface WalletState {
  address: string;
  keys: SealKeyPair | null; // this browser's encryption key for the address, if any
  registered: boolean;
}

const seedKey = (a: string) => `veilbooks.kemseed.${a}`;
const toHex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
const fromHex = (s: string) => Uint8Array.from(s.match(/../g)!.map((h) => parseInt(h, 16)));

function loadKeys(address: string): SealKeyPair | null {
  try {
    const s = localStorage.getItem(seedKey(address));
    return s ? sealKeysFromSeed(fromHex(s)) : null;
  } catch {
    return null;
  }
}

/** Encryption-key registration for the account connected in the sidebar. Connecting itself lives in the sidebar wallet. */
export default function WalletBar({ onChange }: { onChange: (w: WalletState | null) => void }) {
  const wallet = useWallet();
  const address = wallet.viewOnly ? null : wallet.address;
  const [keys, setKeys] = useState<SealKeyPair | null>(null);
  const [registered, setRegistered] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function refresh(a: string, k: SealKeyPair | null) {
    try {
      const reg = await fetchKemKey(a);
      setRegistered(!!reg && !!k && toHex(reg.mlkemPublicKey) === toHex(k.mlkemPublicKey));
    } catch {
      setRegistered(false);
    }
  }

  useEffect(() => {
    if (!address) {
      setKeys(null);
      setRegistered(false);
      return;
    }
    const k = loadKeys(address);
    setKeys(k);
    void refresh(address, k);
  }, [address]);

  useEffect(() => {
    onChange(address ? { address, keys, registered } : null);
  }, [address, keys, registered, onChange]);

  async function doRegister() {
    if (!address) return;
    setBusy(true);
    setMsg(null);
    try {
      const k = keys ?? generateSealKeys();
      try {
        localStorage.setItem(seedKey(address), toHex(k.seed)); // testnet demo: stays in this browser only
      } catch {
        /* storage may be blocked; the key then lives only until this page closes */
      }
      setKeys(k);
      const r = await registerEncryptionKey(address, k);
      setMsg({ ok: !r.warning, text: r.warning ?? `Registered. Transaction ${r.txHash}` });
      await refresh(address, k);
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section>
      <h2>Encryption key</h2>
      {!address ? (
        <p className="muted">Connect your wallet from the sidebar to register an encryption key, so others can seal invoices to you. The demo below works without it, using guest keys.</p>
      ) : (
        <>
          <p>Account: <code>{address}</code></p>
          <p>
            Encryption key: {registered ? <b className="ok">registered on chain</b> : <b className="no">not registered</b>}{" "}
            <button onClick={doRegister} disabled={busy}>{keys ? "Register again" : "Create and register"}</button>
          </p>
          <p className="muted">The encryption key stays in this browser (testnet demo). Others can seal invoices to you once it is registered.</p>
        </>
      )}
      {msg && <p className={msg.ok ? "ok" : "no"}>{msg.text}</p>}
    </section>
  );
}

/** Read-only chain access through our own origin (see vite.config.ts and vercel.json). */
export const REST_BASE = "/chain";

export type Fetcher = (url: string) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

const defaultFetch: Fetcher = (u) => fetch(u);

function fromWire(s: string): Uint8Array {
  if (/^([0-9a-f]{2})+$/i.test(s)) return Uint8Array.from(s.match(/../g)!.map((h) => parseInt(h, 16)));
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

/** Balance in uqor as a bigint (0 when the account holds nothing). */
export async function fetchBalanceUqor(address: string, f: Fetcher = defaultFetch): Promise<bigint> {
  const res = await f(`${REST_BASE}/cosmos/bank/v1beta1/balances/${encodeURIComponent(address)}`);
  if (!res.ok) throw new Error(`balance lookup failed (HTTP ${res.status})`);
  const body = (await res.json()) as { balances?: { denom: string; amount: string }[] };
  return BigInt(body.balances?.find((b) => b.denom === "uqor")?.amount ?? "0");
}

export interface RegisteredKemKey {
  address: string;
  mlkemPublicKey: Uint8Array;
}

/** The ML-KEM-1024 key an address has registered, or undefined when it has none. */
export async function fetchKemKey(address: string, f: Fetcher = defaultFetch): Promise<RegisteredKemKey | undefined> {
  const res = await f(`${REST_BASE}/qorechain/pqc/v1/kem/${encodeURIComponent(address)}`);
  if (!res.ok) throw new Error(`key lookup failed (HTTP ${res.status})`);
  const body = (await res.json()) as { found?: boolean; key?: Record<string, unknown> | null };
  if (body.found !== true || !body.key) return undefined;
  const k = body.key;
  const raw = (k.public_key ?? k.publicKey) as string | undefined;
  if (typeof raw !== "string" || raw === "") return undefined;
  const bytes = fromWire(raw);
  if (bytes.length !== 1568) throw new Error(`unexpected ML-KEM key length ${bytes.length}`);
  return { address, mlkemPublicKey: bytes };
}

export const formatQor = (uqor: bigint): string => `${(Number(uqor) / 1e6).toLocaleString(undefined, { maximumFractionDigits: 6 })} QOR`;

export const isQorAddress = (s: string): boolean => /^qor1[0-9a-z]{38,}$/.test(s);

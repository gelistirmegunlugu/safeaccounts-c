/** Şifreli kasa: rastgele veri anahtarı, şifreden türetilen anahtarla sarılır. Şifre hiçbir yere yazılmaz ve gönderilmez. */
export interface LockRecord { v: 1; salt: Uint8Array; iter: number; iv: Uint8Array; wrapped: ArrayBuffer }
export interface Sealed { enc: 1; iv: Uint8Array; data: ArrayBuffer }
export const MIN_PASSWORD = 8
const ITER = 600_000, S = () => crypto.subtle, rand = (n: number) => crypto.getRandomValues(new Uint8Array(n))
let key: CryptoKey | null = null
export const unlocked = () => !!key
const derive = async (pw: string, salt: Uint8Array, iter: number) => S().deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations: iter }, await S().importKey('raw', new TextEncoder().encode(pw.normalize('NFC')), 'PBKDF2', false, ['deriveKey']), { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
const wrap = async (raw: BufferSource, pw: string): Promise<LockRecord> => { const salt = rand(16), iv = rand(12); return { v: 1, salt, iter: ITER, iv, wrapped: await S().encrypt({ name: 'AES-GCM', iv }, await derive(pw, salt, ITER), raw) } }
const unwrap = async (r: LockRecord, pw: string) => { const k = await derive(pw, r.salt, r.iter); try { return await S().decrypt({ name: 'AES-GCM', iv: r.iv as BufferSource }, k, r.wrapped) } catch { return null } }
const use = async (raw: BufferSource) => { key = await S().importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']) }
export async function createLock(pw: string) { const raw = rand(32), rec = await wrap(raw, pw); return { rec, activate: () => use(raw) } }
export async function openLock(rec: LockRecord, pw: string) { const raw = await unwrap(rec, pw); if (!raw) return false; await use(raw); return true }
/** Yalnız sarma değişir; kayıtlar yeniden şifrelenmez, yarıda kalma tehlikesi yoktur. */
export async function rewrap(rec: LockRecord, oldPw: string, newPw: string) { const raw = await unwrap(rec, oldPw); return raw ? wrap(raw, newPw) : null }

export const isSealed = (v: unknown): v is Sealed => !!v && (v as Sealed).enc === 1 && !!(v as Sealed).iv
/** [başlık uzunluğu][JSON][ham bayt] */
export async function seal(v: unknown): Promise<Sealed> {
  if (!key) throw new Error('Kasa kilitli.')
  const o = v as { data?: unknown }, bin = o?.data instanceof ArrayBuffer ? new Uint8Array(o.data) : null
  const head = new TextEncoder().encode(JSON.stringify(bin ? { ...o, data: null } : { v })), buf = new Uint8Array(5 + head.length + (bin?.length ?? 0))
  new DataView(buf.buffer).setUint32(0, head.length); buf[4] = bin ? 1 : 0; buf.set(head, 5); if (bin) buf.set(bin, 5 + head.length)
  const iv = rand(12); return { enc: 1, iv, data: await S().encrypt({ name: 'AES-GCM', iv }, key, buf) }
}
export async function unseal(s: Sealed): Promise<unknown> {
  if (!key) throw new Error('Kasa kilitli.')
  const b = await S().decrypt({ name: 'AES-GCM', iv: s.iv as BufferSource }, key, s.data), n = new DataView(b).getUint32(0), bin = new Uint8Array(b)[4] === 1, j = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 5, n)))
  return bin ? { ...j, data: b.slice(5 + n) } : j.v
}

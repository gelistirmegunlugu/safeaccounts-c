/** Küçük IndexedDB sarmalayıcısı. Bütün veri bu tarayıcıda, şifreli durur. */
import { createLock, isSealed, openLock, rewrap, seal, unseal, type LockRecord } from './vault'
type Store = 'kv' | 'assets'
let p: Promise<IDBDatabase> | null = null
const open = () => p ??= new Promise((ok, no) => {
  const r = indexedDB.open('safeaccounts-editor', 1)
  r.onupgradeneeded = () => { r.result.createObjectStore('kv'); r.result.createObjectStore('assets') }
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error)
})
const run = async <T>(s: Store, mode: IDBTransactionMode, f: (o: IDBObjectStore) => IDBRequest): Promise<T> => {
  const db = await open()
  return new Promise((ok, no) => { const t = db.transaction(s, mode), r = f(t.objectStore(s)); t.oncomplete = () => ok(r.result as T); t.onerror = t.onabort = () => no(t.error) })
}
const rawGet = <T>(s: Store, k: string) => run<T | undefined>(s, 'readonly', o => o.get(k)), rawPut = (s: Store, k: string, v: unknown) => run<void>(s, 'readwrite', o => o.put(v, k))
// Şifreleme eşzamansız olduğundan yazmalar sıraya girer; eski sürüm yenisinin üstüne yazamaz.
let queue: Promise<unknown> = Promise.resolve()
const line = <T>(f: () => Promise<T>): Promise<T> => { const r = queue.then(f); queue = r.catch(() => {}); return r }
export async function dbGet<T>(s: Store, k: string): Promise<T | undefined> { const v = await rawGet(s, k); return (isSealed(v) ? await unseal(v) : v) as T | undefined }
export const dbPut = (s: Store, k: string, v: unknown) => line(async () => rawPut(s, k, await seal(v)))
export const dbDel = (s: Store, k: string) => line(() => run<void>(s, 'readwrite', o => o.delete(k)))
export const dbKeys = (s: Store) => run<string[]>(s, 'readonly', o => o.getAllKeys())

// ---------- Kilit ----------
const LOCK = 'lock'
export const hasLock = async () => !!(await rawGet<LockRecord>('kv', LOCK))
/** Kilitten önce yazılmış açık kayıtları tek tek şifreler. Yarıda kalırsa sonraki girişte sürer. */
async function sealOld() { for (const s of ['kv', 'assets'] as const) for (const k of await dbKeys(s)) { if (s === 'kv' && k === LOCK) continue; const v = await rawGet(s, k); if (v !== undefined && !isSealed(v)) await dbPut(s, k, v) } }
export async function setupLock(pw: string) { if (await hasLock()) throw new Error('Bu tarayıcıda zaten bir şifre var. Sayfayı yenile.'); const { rec, activate } = await createLock(pw); await rawPut('kv', LOCK, rec); await activate(); await sealOld() }
export async function unlock(pw: string) { const rec = await rawGet<LockRecord>('kv', LOCK); if (!rec || !await openLock(rec, pw)) return false; await sealOld(); return true }
export async function changePassword(oldPw: string, newPw: string) { const rec = await rawGet<LockRecord>('kv', LOCK), n = rec && await rewrap(rec, oldPw, newPw); if (!n) return false; await rawPut('kv', LOCK, n); return true }
export async function wipe() { await run('kv', 'readwrite', o => o.clear()); await run('assets', 'readwrite', o => o.clear()) }

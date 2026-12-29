/** Küçük IndexedDB sarmalayıcısı. Bütün veri bu tarayıcıda kalır. */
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
export const dbGet = <T>(s: Store, k: string) => run<T | undefined>(s, 'readonly', o => o.get(k))
export const dbPut = (s: Store, k: string, v: unknown) => run<void>(s, 'readwrite', o => o.put(v, k))
export const dbDel = (s: Store, k: string) => run<void>(s, 'readwrite', o => o.delete(k))
export const dbKeys = (s: Store) => run<string[]>(s, 'readonly', o => o.getAllKeys())

import { useEffect, useState, type FormEvent } from 'react'
import { set, toast, useStore } from '../state/store'
import { changePassword, hasLock, setupLock, unlock, wipe } from '../state/db'
import { MIN_PASSWORD } from '../state/vault'
import { App } from './App'
import { Icon, Modal } from './controls'
import { start } from '../state/start'
const Pass = ({ label, value, onChange, fresh, focus, show }: { label: string; value: string; onChange: (v: string) => void; fresh?: boolean; focus?: boolean; show: boolean }) => <label className="fld">{label}<input type={show ? 'text' : 'password'} autoFocus={focus} autoComplete={fresh ? 'new-password' : 'current-password'} value={value} onChange={e => onChange(e.target.value)} /></label>
const problem = (a: string, b: string) => a.length < MIN_PASSWORD ? `Şifre en az ${MIN_PASSWORD} karakter olmalı.` : a !== b ? 'İki şifre aynı değil.' : ''
export function Gate() {
  const gate = useStore(s => s.gate), [a, setA] = useState(''), [b, setB] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [show, setShow] = useState(false), [lost, setLost] = useState(false), [word, setWord] = useState('')
  useEffect(() => { hasLock().then(h => set({ gate: h ? 'locked' : 'setup' }), () => { set({ gate: 'open' }); void start(); toast('Bu tarayıcı yerel kayda izin vermiyor. Çalışmaların saklanmaz; projeyi dosya olarak indir.', 'error') }) }, [])
  if (gate === 'open') return <App />
  if (gate === 'checking') return <div className="gate" />
  const setup = gate === 'setup'
  const go = async (e: FormEvent) => {
    e.preventDefault(); if (busy) return; const p = setup ? problem(a, b) : ''; if (p) { setErr(p); return }
    setBusy(true); setErr('')
    try { if (setup) await setupLock(a); else if (!await unlock(a)) { setErr('Şifre yanlış.'); setBusy(false); return } set({ gate: 'open' }); await start() } catch (x) { setErr((x as Error).message || 'Kasa açılamadı.'); setBusy(false) }
  }
  return <div className="gate"><form onSubmit={go}><span className="logo" aria-hidden><Icon d="M14 3 5 14h6l-1 7 9-11h-6z" s={24} /></span><h1>{setup ? 'Şifreni belirle' : 'SafeAccounts editörü'}</h1>
    {setup && <p>Projelerin bu tarayıcıda bu şifreyle şifrelenir. Şifre hiçbir yere gönderilmez, unutursan kurtarılamaz.</p>}
    <Pass label="Şifre" value={a} onChange={setA} fresh={setup} focus show={show} />{setup && <Pass label="Şifre (tekrar)" value={b} onChange={setB} fresh show={show} />}
    <label className="toggle"><input type="checkbox" checked={show} onChange={e => setShow(e.target.checked)} /><span />Şifreyi göster</label>
    {err && <p className="err" role="alert">{err}</p>}<button className="btn text pri" disabled={busy || !a}>{busy ? 'Açılıyor…' : setup ? 'Şifreyi kaydet ve gir' : 'Giriş yap'}</button>
    {!setup && !lost && <button type="button" className="link" onClick={() => setLost(true)}>Şifremi unuttum</button>}
    {!setup && lost && <div className="lost"><p>Şifre kurtarılamaz. Sıfırlarsan bu tarayıcıdaki bütün projeler kalıcı olarak silinir. İndirdiğin yedek dosyası varsa sonra geri yükleyebilirsin.</p><label className="fld">Onaylamak için SİL yaz<input value={word} onChange={e => setWord(e.target.value)} /></label><button type="button" className="btn text" disabled={word.trim().toLocaleUpperCase('tr-TR') !== 'SİL'} onClick={async () => { try { await wipe(); location.reload() } catch { setErr('Kayıtlar silinemedi.') } }}>Her şeyi sil ve sıfırla</button></div>}
  </form></div>
}
export function PasswordDialog({ onClose }: { onClose: () => void }) {
  const [o, setO] = useState(''), [a, setA] = useState(''), [b, setB] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [show, setShow] = useState(false)
  const go = async (e: FormEvent) => { e.preventDefault(); const p = problem(a, b); if (p) { setErr(p); return } setBusy(true); try { if (await changePassword(o, a)) { toast('Şifre değişti.', 'ok'); onClose() } else setErr('Şu anki şifre yanlış.') } catch { setErr('Şifre değiştirilemedi. Eski şifren geçerli.') } setBusy(false) }
  return <Modal title="Şifreyi değiştir" onClose={onClose}><form className="pw" onSubmit={go}><Pass label="Şu anki şifre" value={o} onChange={setO} focus show={show} /><Pass label="Yeni şifre" value={a} onChange={setA} fresh show={show} /><Pass label="Yeni şifre (tekrar)" value={b} onChange={setB} fresh show={show} /><label className="toggle"><input type="checkbox" checked={show} onChange={e => setShow(e.target.checked)} /><span />Şifreleri göster</label>{err && <p className="err" role="alert">{err}</p>}<button className="btn text pri" disabled={busy}>Değiştir</button></form></Modal>
}

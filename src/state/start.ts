import { prepare } from '../engine/export'
import { get, loadState, set, startAutosave, toast } from './store'
import { startProjectSync } from './project'
/** Kasa açıldıktan sonra kayıtları yükler ve otomatik kaydı başlatır. */
export async function start() {
  await loadState()
  try { await prepare(get().scene) } catch (e) { toast((e as Error).message, 'error') }
  startAutosave(); startProjectSync(); set({ ready: true })
}

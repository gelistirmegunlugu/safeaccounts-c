import { createRoot } from 'react-dom/client'
import './styles.css'
import { App } from './ui/App'
import { loadState, startAutosave, set, get, toast } from './state/store'
import { prepare } from './engine/export'
import * as store from './state/store'
import * as commands from './state/commands'
import * as project from './state/project'
import * as template from './engine/template'
import * as render from './engine/render'
import * as exporter from './engine/export'
createRoot(document.getElementById('root')!).render(<App />)
void (async () => {
  await loadState()
  try { await prepare(get().scene) } catch (e) { toast((e as Error).message, 'error') }
  startAutosave(); set({ ready: true })
})()
// Otomatik testler ve karşılaştırma betiği uygulamanın gerçek motorunu buradan çağırır.
Object.assign(window, { SA: { ...template, ...render, ...exporter, store, commands, project } })

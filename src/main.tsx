import { createRoot } from 'react-dom/client'
import './styles.css'
import { Gate } from './ui/Gate'
import * as store from './state/store'
import * as commands from './state/commands'
import * as project from './state/project'
import * as schemes from './engine/schemes'
import * as template from './engine/template'
import * as render from './engine/render'
import * as exporter from './engine/export'
createRoot(document.getElementById('root')!).render(<Gate />)
// Otomatik testler ve karşılaştırma betiği uygulamanın gerçek motorunu buradan çağırır.
Object.assign(window, { SA: { ...template, ...render, ...exporter, store, commands, project, schemes } })

import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import './index.css'
import App from './App.tsx'

// No StrictMode: its dev-only double mount drops the DOM node of the first drei <Html> label.
createRoot(document.getElementById('root')!).render(<App />)

import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './components/App'
import './index.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)

// a Quran verse must be drawn in the Uthmani face, and a canvas draw cannot wait
// for a font, so pull it in at boot and keep it warm for the first caption
void document.fonts?.load('40px "Amiri Quran"').catch(() => {})

// the editor installs as an app and opens offline: register the shell worker, but
// never on a measurement run, which must always read the live build
if ('serviceWorker' in navigator && !window.location.search.includes('measure=')) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js').catch(() => {
      /* offline support is a bonus: a failed registration must not block the editor */
    })
  })
}

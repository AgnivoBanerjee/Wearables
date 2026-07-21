import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './delivery/App.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

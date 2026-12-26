import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { openingSource } from './hooks'
import './index.css'

const root = createRoot(document.getElementById('root')!)
openingSource().then((start) =>
  root.render(
    <StrictMode>
      <App start={start} />
    </StrictMode>,
  ),
)

import '@fontsource-variable/anybody/wdth.css'
import '@fontsource-variable/gabarito'
import '@fontsource/noto-sans-sc/400.css'
import '@fontsource/noto-sans-sc/600.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { openingSource } from './hooks'
import Safe from './Safe'
import './look/base.css'
import './app.css'
import { startLoop } from './look/loop'
import { startTouch } from './look/touch'

startTouch()
startLoop(document.getElementById('bg') as HTMLCanvasElement)

const root = createRoot(document.getElementById('root')!)
openingSource().then((start) =>
  root.render(
    <StrictMode>
      <Safe>
        <App start={start} />
      </Safe>
    </StrictMode>,
  ),
)

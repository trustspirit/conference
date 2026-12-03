import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './lib/i18n'
// Self-hosted: the CSP blocks third-party font/style origins.
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css'
import 'trust-ui-react/styles.css'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
)

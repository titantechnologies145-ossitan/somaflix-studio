import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { AuthGate } from './components/AuthGate';
import { BetaReaderView } from './components/BetaReaderView';
import './styles.css';

const betaToken = new URLSearchParams(window.location.search).get('beta');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {betaToken ? <BetaReaderView token={betaToken} /> : <AuthGate><App /></AuthGate>}
  </StrictMode>,
);

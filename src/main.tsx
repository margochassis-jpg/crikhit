import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';

// Bloque le zoom par pincement et le double-tap (Safari ignore user-scalable=no).
document.addEventListener('gesturestart', (e) => e.preventDefault());
let dernierAppui = 0;
document.addEventListener(
  'touchend',
  (e) => {
    const t = Date.now();
    if (t - dernierAppui < 300 && !(e.target as HTMLElement).closest('input, textarea')) e.preventDefault();
    dernierAppui = t;
  },
  { passive: false },
);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

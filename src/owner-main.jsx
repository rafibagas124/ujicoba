import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import OwnerApp from './OwnerApp';

if ('serviceWorker' in navigator && window.location.protocol !== 'file:') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <OwnerApp />
  </StrictMode>
);

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';

if ('serviceWorker' in navigator && window.location.protocol !== 'file:') {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js')
      .then((registration) => {
        // Cek update versi aplikasi secara berkala setiap 60 detik
        setInterval(() => {
          registration.update().catch(() => {});
        }, 60000);
      })
      .catch((err) => {
        console.warn('Service Worker gagal terdaftar:', err);
      });
  });

  // Jika Service Worker versi baru aktif setelah maintenance, muat ulang agar memakai versi terbaru
  let refreshing = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (refreshing) return;
    refreshing = true;
    window.location.reload();
  });
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
);

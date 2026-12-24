/**
 * Shared real-time PWA updater untuk semua portal terinstall:
 * - index.html (User Biasa)
 * - admin.html (Admin)
 * - owner.html (Owner)
 *
 * Memastikan aplikasi yang terinstall di Mobile (Android/iOS) & Laptop (Windows/macOS)
 * selalu menerima update kode & data secara real-time tanpa tertahan cache lama.
 */
export function registerRealtimePWA() {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  if (window.location.protocol === 'file:') return;

  let refreshing = false;

  const triggerReloadOnce = () => {
    if (refreshing) return;
    refreshing = true;
    window.location.reload();
  };

  navigator.serviceWorker.addEventListener('controllerchange', triggerReloadOnce);

  navigator.serviceWorker.addEventListener('message', (event) => {
    if (event.data?.type === 'SW_UPDATED') {
      // Beri tahu SyncContext agar data juga langsung disegarkan
      window.dispatchEvent(new CustomEvent('ruangaset:sw_updated', { detail: event.data }));
    }
  });

  window.addEventListener('load', async () => {
    try {
      const registration = await navigator.serviceWorker.register('/sw.js', {
        updateViaCache: 'none',
      });

      const activateWaiting = (reg) => {
        if (reg.waiting) {
          reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        }
      };

      activateWaiting(registration);

      registration.addEventListener('updatefound', () => {
        const newWorker = registration.installing;
        if (!newWorker) return;
        newWorker.addEventListener('statechange', () => {
          if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
            activateWaiting(registration);
          }
        });
      });

      const checkUpdateNow = () => {
        if (document.visibilityState && document.visibilityState !== 'visible') return;
        registration.update().catch(() => {});
      };

      // Cek update Service Worker saat app dibuka kembali dari background (HP & Laptop)
      setInterval(checkUpdateNow, 30000);
      window.addEventListener('focus', checkUpdateNow);
      window.addEventListener('online', checkUpdateNow);
      window.addEventListener('pageshow', checkUpdateNow);
      document.addEventListener('visibilitychange', checkUpdateNow);
    } catch (err) {
      console.warn('Service Worker gagal terdaftar:', err);
    }
  });
}

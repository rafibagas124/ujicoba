import { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { api } from '../api';

const SyncContext = createContext(null);

export function SyncProvider({ children }) {
  const [connectionState, setConnectionState] = useState('online'); // 'online' | 'reconnecting' | 'maintenance'
  const [maintenance, setMaintenance] = useState(false);
  const [maintenanceMessage, setMaintenanceMessage] = useState('');
  const [dataVersion, setDataVersion] = useState(0);
  const [lastSyncedAt, setLastSyncedAt] = useState(() => new Date());
  const [syncNotice, setSyncNotice] = useState(null);
  const [updatingApp, setUpdatingApp] = useState(false);
  const [isInstalledApp, setIsInstalledApp] = useState(false);

  const initialVersionRef = useRef(null);
  const lastServerRevisionRef = useRef(null);
  const wasOfflineOrMaintRef = useRef(false);
  const noticeTimerRef = useRef(null);
  const broadcastRef = useRef(null);

  useEffect(() => {
    const checkStandalone = () => {
      const standalone =
        window.matchMedia?.('(display-mode: standalone)').matches ||
        window.navigator.standalone === true;
      setIsInstalledApp(Boolean(standalone));
    };
    checkStandalone();
    const mq = window.matchMedia?.('(display-mode: standalone)');
    mq?.addEventListener?.('change', checkStandalone);
    return () => mq?.removeEventListener?.('change', checkStandalone);
  }, []);

  const showNotice = useCallback((text, tone = 'success') => {
    setSyncNotice({ text, tone });
    clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = setTimeout(() => setSyncNotice(null), 4500);
  }, []);

  const triggerDataSync = useCallback(
    (noticeText = null, shouldBroadcast = false) => {
      setDataVersion((v) => v + 1);
      setLastSyncedAt(new Date());
      if (noticeText) {
        showNotice(noticeText, 'success');
      }
      if (shouldBroadcast && broadcastRef.current) {
        try {
          broadcastRef.current.postMessage({ type: 'DATA_SYNC' });
        } catch {
          // ignore
        }
      }
    },
    [showNotice]
  );

  const checkAppVersionAndReload = useCallback(
    async (serverVersion) => {
      if (!serverVersion) return;
      if (!initialVersionRef.current) {
        initialVersionRef.current = serverVersion;
        return;
      }
      if (initialVersionRef.current !== serverVersion) {
        setUpdatingApp(true);
        showNotice('Update versi terbaru tersedia! Memperbarui aplikasi secara otomatis...', 'info');
        try {
          if ('serviceWorker' in navigator) {
            const reg = await navigator.serviceWorker.getRegistration();
            await reg?.update();
            if (reg?.waiting) {
              reg.waiting.postMessage({ type: 'SKIP_WAITING' });
            }
          }
          if ('caches' in window) {
            const keys = await caches.keys();
            await Promise.all(keys.map((k) => caches.delete(k)));
          }
        } catch {
          // ignore
        }
        setTimeout(() => {
          window.location.reload();
        }, 1200);
      }
    },
    [showNotice]
  );

  const applyServerStatus = useCallback(
    async (status) => {
      const isMaint = Boolean(status.maintenance);
      setMaintenance(isMaint);
      setMaintenanceMessage(status.maintenance_message || '');
      setConnectionState(isMaint ? 'maintenance' : 'online');
      setLastSyncedAt(new Date());

      await checkAppVersionAndReload(status.version);

      const rev = status.data_revision;
      const revChanged =
        typeof rev === 'number' &&
        lastServerRevisionRef.current !== null &&
        rev !== lastServerRevisionRef.current;
      if (typeof rev === 'number') {
        lastServerRevisionRef.current = rev;
      }

      if (wasOfflineOrMaintRef.current && !isMaint) {
        wasOfflineOrMaintRef.current = false;
        triggerDataSync('Sistem kembali normal — seluruh data telah diperbarui otomatis!', true);
      } else if (revChanged && !isMaint) {
        triggerDataSync(null, true);
      }

      if (isMaint) {
        wasOfflineOrMaintRef.current = true;
      }
    },
    [checkAppVersionAndReload, triggerDataSync]
  );

  useEffect(() => {
    let es = null;
    let reconnectTimer = null;
    let pollInterval = null;
    let disposed = false;

    // Sinkron instan antar jendela PWA / tab di perangkat yang sama
    if ('BroadcastChannel' in window) {
      try {
        const ch = new BroadcastChannel('ruangaset_realtime_sync');
        broadcastRef.current = ch;
        ch.onmessage = (ev) => {
          if (ev.data?.type === 'DATA_SYNC') {
            setDataVersion((v) => v + 1);
            setLastSyncedAt(new Date());
          }
        };
      } catch {
        broadcastRef.current = null;
      }
    }

    const pollStatusOnce = async ({ forceRefresh = false } = {}) => {
      if (disposed) return null;
      // Hemat baterai HP saat aplikasi diminimize di background
      if (!forceRefresh && document.visibilityState && document.visibilityState !== 'visible') {
        return null;
      }
      try {
        const status = await api.getSystemStatus();
        await applyServerStatus(status);
        return status;
      } catch {
        wasOfflineOrMaintRef.current = true;
        setConnectionState('reconnecting');
        return null;
      }
    };

    const connectSSE = () => {
      if (disposed) return;
      if (es) {
        es.close();
        es = null;
      }

      es = new EventSource('/api/events');

      es.addEventListener('connected', (event) => {
        try {
          const payload = JSON.parse(event.data);
          applyServerStatus(payload);
        } catch {
          setConnectionState('online');
        }
      });

      es.addEventListener('data_changed', (event) => {
        try {
          const payload = JSON.parse(event.data);
          if (typeof payload.data_revision === 'number') {
            lastServerRevisionRef.current = payload.data_revision;
          }
          if (payload.reason === 'maintenance_finished') {
            triggerDataSync('Maintenance selesai! Seluruh data telah diperbarui otomatis.', true);
          } else {
            triggerDataSync(null, true);
          }
        } catch {
          triggerDataSync(null, true);
        }
      });

      es.addEventListener('maintenance_changed', (event) => {
        try {
          const payload = JSON.parse(event.data);
          applyServerStatus(payload);
        } catch {
          // ignore
        }
      });

      es.addEventListener('account_revoked', (event) => {
        try {
          const payload = JSON.parse(event.data);
          window.dispatchEvent(new CustomEvent('ruangaset:account_revoked', { detail: payload }));
        } catch {
          // ignore
        }
      });

      es.onerror = async () => {
        if (es) {
          es.close();
          es = null;
        }
        const status = await pollStatusOnce({ forceRefresh: true });
        if (disposed) return;
        if (status?.online && status.sse_supported === false) {
          return;
        }
        clearTimeout(reconnectTimer);
        reconnectTimer = setTimeout(connectSSE, 3000);
      };
    };

    const initSync = async () => {
      const status = await pollStatusOnce({ forceRefresh: true });
      if (disposed) return;

      if (status?.sse_supported) {
        connectSSE();
        pollInterval = setInterval(() => pollStatusOnce(), 30000);
      } else {
        // Mode Vercel / Serverless: polling real-time setiap 4 detik saat aplikasi aktif di layar
        pollInterval = setInterval(() => pollStatusOnce(), 4000);
      }
    };

    initSync();

    // Saat aplikasi terinstall (Mobile / Laptop) dibuka kembali dari background atau internet pulih:
    // langsung cek status terbaru, segarkan data, dan periksa update PWA!
    const handleAppResume = async () => {
      if (document.visibilityState && document.visibilityState !== 'visible') return;
      const status = await pollStatusOnce({ forceRefresh: true });
      if (status?.online && !status.maintenance) {
        triggerDataSync();
      }
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        reg?.update().catch(() => {});
      }
    };

    const handleSwUpdated = () => {
      showNotice('Aplikasi diperbarui ke versi terbaru secara otomatis!', 'info');
      triggerDataSync();
    };

    window.addEventListener('online', handleAppResume);
    window.addEventListener('focus', handleAppResume);
    window.addEventListener('pageshow', handleAppResume);
    document.addEventListener('visibilitychange', handleAppResume);
    window.addEventListener('ruangaset:sw_updated', handleSwUpdated);

    return () => {
      disposed = true;
      if (es) es.close();
      if (broadcastRef.current) {
        broadcastRef.current.close();
        broadcastRef.current = null;
      }
      clearTimeout(reconnectTimer);
      clearTimeout(noticeTimerRef.current);
      clearInterval(pollInterval);
      window.removeEventListener('online', handleAppResume);
      window.removeEventListener('focus', handleAppResume);
      window.removeEventListener('pageshow', handleAppResume);
      document.removeEventListener('visibilitychange', handleAppResume);
      window.removeEventListener('ruangaset:sw_updated', handleSwUpdated);
    };
  }, [applyServerStatus, showNotice, triggerDataSync]);

  const toggleMaintenance = async (nextState, customMessage) => {
    const res = await api.setMaintenanceMode({
      maintenance: nextState,
      message: customMessage,
    });
    setMaintenance(Boolean(res.maintenance));
    setMaintenanceMessage(res.maintenance_message || '');
    setConnectionState(res.maintenance ? 'maintenance' : 'online');
    return res;
  };

  return (
    <SyncContext.Provider
      value={{
        connectionState,
        maintenance,
        maintenanceMessage,
        dataVersion,
        lastSyncedAt,
        syncNotice,
        updatingApp,
        isInstalledApp,
        triggerDataSync,
        toggleMaintenance,
      }}
    >
      {children}
    </SyncContext.Provider>
  );
}

export function useSync() {
  const ctx = useContext(SyncContext);
  if (!ctx) {
    throw new Error('useSync harus digunakan di dalam SyncProvider');
  }
  return ctx;
}

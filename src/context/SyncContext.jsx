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

  const initialVersionRef = useRef(null);
  const wasOfflineOrMaintRef = useRef(false);
  const noticeTimerRef = useRef(null);

  const showNotice = useCallback((text, tone = 'success') => {
    setSyncNotice({ text, tone });
    clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = setTimeout(() => setSyncNotice(null), 4500);
  }, []);

  const triggerDataSync = useCallback((noticeText = null) => {
    setDataVersion((v) => v + 1);
    setLastSyncedAt(new Date());
    if (noticeText) {
      showNotice(noticeText, 'success');
    }
  }, [showNotice]);

  const checkAppVersionAndReload = useCallback(async (serverVersion) => {
    if (!serverVersion) return;
    if (!initialVersionRef.current) {
      initialVersionRef.current = serverVersion;
      return;
    }
    if (initialVersionRef.current !== serverVersion) {
      setUpdatingApp(true);
      showNotice('Versi baru aplikasi terdeteksi setelah maintenance! Memperbarui otomatis...', 'info');
      try {
        if ('serviceWorker' in navigator) {
          const reg = await navigator.serviceWorker.getRegistration();
          await reg?.update();
        }
        if ('caches' in window) {
          const keys = await caches.keys();
          await Promise.all(keys.map((k) => caches.delete(k)));
        }
      } catch {
        // ignore cache cleanup errors
      }
      setTimeout(() => {
        window.location.reload();
      }, 1600);
    }
  }, [showNotice]);

  // Live SSE + auto-reconnect after server restart or maintenance
  useEffect(() => {
    let es = null;
    let reconnectTimer = null;
    let disposed = false;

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
          const isMaint = Boolean(payload.maintenance);
          setMaintenance(isMaint);
          setMaintenanceMessage(payload.maintenance_message || '');
          setConnectionState(isMaint ? 'maintenance' : 'online');
          checkAppVersionAndReload(payload.version);

          if (wasOfflineOrMaintRef.current && !isMaint) {
            wasOfflineOrMaintRef.current = false;
            triggerDataSync('Koneksi pulih setelah maintenance — data diperbarui otomatis!');
          } else {
            setLastSyncedAt(new Date());
          }
          if (isMaint) {
            wasOfflineOrMaintRef.current = true;
          }
        } catch {
          setConnectionState('online');
        }
      });

      es.addEventListener('data_changed', (event) => {
        try {
          const payload = JSON.parse(event.data);
          if (payload.reason === 'maintenance_finished') {
            triggerDataSync('Maintenance selesai! Seluruh data telah diperbarui otomatis.');
          } else {
            triggerDataSync();
          }
        } catch {
          triggerDataSync();
        }
      });

      es.addEventListener('maintenance_changed', (event) => {
        try {
          const payload = JSON.parse(event.data);
          const isMaint = Boolean(payload.maintenance);
          setMaintenance(isMaint);
          setMaintenanceMessage(payload.maintenance_message || '');
          setConnectionState(isMaint ? 'maintenance' : 'online');
          checkAppVersionAndReload(payload.version);

          if (isMaint) {
            wasOfflineOrMaintRef.current = true;
          } else {
            wasOfflineOrMaintRef.current = false;
            triggerDataSync('Maintenance selesai! Data & tampilan diperbarui otomatis.');
          }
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

      es.onerror = () => {
        wasOfflineOrMaintRef.current = true;
        setConnectionState('reconnecting');
        if (es) {
          es.close();
          es = null;
        }
        clearTimeout(reconnectTimer);
        reconnectTimer = setTimeout(connectSSE, 3000);
      };
    };

    connectSSE();

    // Auto-check server status & SW updates when user returns to tab or internet reconnects
    const handleWakeup = async () => {
      if (document.visibilityState && document.visibilityState !== 'visible') return;
      try {
        const status = await api.getSystemStatus();
        const isMaint = Boolean(status.maintenance);
        setMaintenance(isMaint);
        setMaintenanceMessage(status.maintenance_message || '');
        setConnectionState(isMaint ? 'maintenance' : 'online');
        await checkAppVersionAndReload(status.version);
        if (!isMaint) {
          triggerDataSync();
        }
        if ('serviceWorker' in navigator) {
          const reg = await navigator.serviceWorker.getRegistration();
          reg?.update().catch(() => {});
        }
      } catch {
        wasOfflineOrMaintRef.current = true;
        setConnectionState('reconnecting');
      }
    };

    window.addEventListener('online', handleWakeup);
    document.addEventListener('visibilitychange', handleWakeup);

    // Periodic safety check every 45s (catches silent proxies or background SW updates)
    const pollInterval = setInterval(handleWakeup, 45000);

    return () => {
      disposed = true;
      if (es) es.close();
      clearTimeout(reconnectTimer);
      clearTimeout(noticeTimerRef.current);
      clearInterval(pollInterval);
      window.removeEventListener('online', handleWakeup);
      document.removeEventListener('visibilitychange', handleWakeup);
    };
  }, [checkAppVersionAndReload, triggerDataSync]);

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

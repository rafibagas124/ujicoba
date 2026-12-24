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
  const lastServerRevisionRef = useRef(null);
  const wasOfflineOrMaintRef = useRef(false);
  const noticeTimerRef = useRef(null);

  const showNotice = useCallback((text, tone = 'success') => {
    setSyncNotice({ text, tone });
    clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = setTimeout(() => setSyncNotice(null), 4500);
  }, []);

  const triggerDataSync = useCallback(
    (noticeText = null) => {
      setDataVersion((v) => v + 1);
      setLastSyncedAt(new Date());
      if (noticeText) {
        showNotice(noticeText, 'success');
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
        showNotice('Update aplikasi terbaru selesai! Memuat ulang otomatis...', 'info');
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
        triggerDataSync('Sistem kembali normal — seluruh data telah diperbarui otomatis!');
      } else if (revChanged && !isMaint) {
        triggerDataSync();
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

    const pollStatusOnce = async () => {
      if (disposed) return null;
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
        // Verifikasi via REST /api/system/status dulu agar tidak palsu menampilkan maintenance
        const status = await pollStatusOnce();
        if (disposed) return;
        if (status?.online && status.sse_supported === false) {
          // Server berjalan dalam mode serverless (mis. Vercel): beralih mulus ke polling tanpa banner error
          return;
        }
        clearTimeout(reconnectTimer);
        reconnectTimer = setTimeout(connectSSE, 3500);
      };
    };

    // Inisialisasi: cek /api/system/status dulu untuk tahu apakah SSE aktif (lokal) atau serverless (Vercel)
    const initSync = async () => {
      const status = await pollStatusOnce();
      if (disposed) return;

      if (status?.sse_supported) {
        connectSSE();
        pollInterval = setInterval(pollStatusOnce, 45000);
      } else {
        // Mode Vercel / Serverless (atau menunggu server pulih): polling ringan setiap 6 detik
        pollInterval = setInterval(pollStatusOnce, 6000);
      }
    };

    initSync();

    const handleWakeup = async () => {
      if (document.visibilityState && document.visibilityState !== 'visible') return;
      await pollStatusOnce();
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        reg?.update().catch(() => {});
      }
    };

    window.addEventListener('online', handleWakeup);
    document.addEventListener('visibilitychange', handleWakeup);

    return () => {
      disposed = true;
      if (es) es.close();
      clearTimeout(reconnectTimer);
      clearTimeout(noticeTimerRef.current);
      clearInterval(pollInterval);
      window.removeEventListener('online', handleWakeup);
      document.removeEventListener('visibilitychange', handleWakeup);
    };
  }, [applyServerStatus, triggerDataSync]);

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

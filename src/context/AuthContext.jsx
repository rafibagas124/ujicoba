import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api, detectPortal, getAuthToken, setAuthToken } from '../api';

const AuthContext = createContext(null);

export function AuthProvider({ portal = detectPortal(), children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [revokedNotice, setRevokedNotice] = useState('');

  const checkSession = useCallback(async () => {
    const token = getAuthToken(portal);
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const res = await api.getAuthMe();
      if (res.authenticated && res.user && res.user.role === portal) {
        setUser(res.user);
      } else {
        setAuthToken('', portal);
        setUser(null);
      }
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, [portal]);

  useEffect(() => {
    checkSession();
  }, [checkSession]);

  // Dengarkan event pencabutan akun (misal Admin dihapus Owner / User dihapus Admin karena rotasi pegawai)
  useEffect(() => {
    const handleRevoked = (ev) => {
      const detail = ev.detail || {};
      setUser((current) => {
        if (current && current.id === detail.user_id) {
          setAuthToken('', portal);
          setRevokedNotice(
            'Akses akun Anda telah dinonaktifkan / dihapus (rotasi pegawai). Silakan hubungi pengelola.'
          );
          return null;
        }
        return current;
      });
    };
    window.addEventListener('ruangaset:account_revoked', handleRevoked);
    return () => window.removeEventListener('ruangaset:account_revoked', handleRevoked);
  }, [portal]);

  const login = async ({ nip, name, portalOverride }) => {
    setRevokedNotice('');
    const targetPortal = portalOverride || portal;
    const res = await api.login({ nip, name, portal: targetPortal });
    if (res.token && res.user) {
      const roleKey = res.user.role || portal;
      setAuthToken(res.token, roleKey);
      if (roleKey === portal) {
        setUser(res.user);
      }
    }
    return res;
  };

  const enterOwnerDirect = useCallback(async () => {
    setRevokedNotice('');
    const res = await api.enterOwnerDirect();
    if (res.token && res.user) {
      setAuthToken(res.token, 'owner');
      setUser(res.user);
    }
    return res;
  }, []);

  const logout = async () => {
    try {
      await api.logout();
    } catch {
      // ignore
    }
    setAuthToken('', portal);
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        portal,
        user,
        admin: user?.role === 'admin' || user?.role === 'owner' ? user : null,
        isAuthenticated: Boolean(user),
        isOwner: user?.role === 'owner',
        isAdmin: user?.role === 'admin' || user?.role === 'owner',
        isRegularUser: user?.role === 'user',
        loading,
        revokedNotice,
        setRevokedNotice,
        login,
        enterOwnerDirect,
        logout,
        checkSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth harus digunakan di dalam AuthProvider');
  }
  return ctx;
}

import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api, getAuthToken, setAuthToken } from '../api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [admin, setAdmin] = useState(null);
  const [loading, setLoading] = useState(true);

  const checkSession = useCallback(async () => {
    const token = getAuthToken();
    if (!token) {
      setAdmin(null);
      setLoading(false);
      return;
    }
    try {
      const res = await api.getAuthMe();
      if (res.authenticated && res.user) {
        setAdmin(res.user);
      } else {
        setAuthToken('');
        setAdmin(null);
      }
    } catch {
      setAdmin(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    checkSession();
  }, [checkSession]);

  const login = async ({ nip, name }) => {
    const res = await api.loginAdmin({ nip, name });
    if (res.token && res.user) {
      setAuthToken(res.token);
      setAdmin(res.user);
    }
    return res;
  };

  const logout = async () => {
    try {
      await api.logoutAdmin();
    } catch {
      // ignore network error on logout
    }
    setAuthToken('');
    setAdmin(null);
  };

  return (
    <AuthContext.Provider
      value={{
        admin,
        isAdmin: Boolean(admin),
        loading,
        login,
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

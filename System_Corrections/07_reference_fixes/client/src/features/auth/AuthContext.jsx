import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { api, onUnauthorized } from '../../lib/apiClient.js';
import { ROLES } from '../../config/roles.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState('loading');

  useEffect(() => {
    let alive = true;

    api.get('/users/me')
      .then((data) => {
        if (!alive) return;
        setUser(data?.user || null);
        setStatus(data?.user ? 'ready' : 'anonymous');
      })
      .catch(() => {
        if (!alive) return;
        setUser(null);
        setStatus('anonymous');
      });

    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => onUnauthorized(() => {
    setUser(null);
    setStatus('anonymous');
    if (!window.location.pathname.startsWith('/login')) {
      const next = encodeURIComponent(window.location.pathname + window.location.search);
      window.location.assign(`/login?next=${next}`);
    }
  }), []);

  const login = useCallback(async (email, password) => {
    const data = await api.post('/auth/login', { email, password });
    setUser(data.user);
    setStatus('ready');
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } finally {
      setUser(null);
      setStatus('anonymous');
    }
  }, []);

  const hasRole = useCallback(
    (...roles) => Boolean(user) && roles.includes(user.role),
    [user]
  );

  const value = useMemo(() => ({
    user,
    status,
    login,
    logout,
    hasRole,
    isAdmin: user?.role === ROLES.ADMIN,
    isAuthenticated: Boolean(user),
  }), [user, status, login, logout, hasRole]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}

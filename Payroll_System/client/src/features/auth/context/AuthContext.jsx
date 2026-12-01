import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { authApi } from '../api/auth.api.js';
import { onSessionExpired } from '../../../lib/authEvents.js';

export const AuthContext = createContext(null);

const ANONYMOUS = Object.freeze({ status: 'anonymous', user: null });

export function AuthProvider({ children }) {
  const [state, setState] = useState({ status: 'loading', user: null });

  useEffect(() => {
    let active = true;

    authApi
      .me()
      .then((user) => {
        if (active) setState({ status: 'ready', user });
      })
      .catch(() => {
        if (active) setState(ANONYMOUS);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(
    () =>
      onSessionExpired(() => {
        setState(ANONYMOUS);
      }),
    []
  );

  const login = useCallback(async (credentials) => {
    const result = await authApi.login(credentials);
    setState({ status: 'ready', user: result.user });
    return result.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      setState(ANONYMOUS);
    }
  }, []);

  const refreshUser = useCallback(async () => {
    const user = await authApi.me();
    setState({ status: 'ready', user });
    return user;
  }, []);

  const changePassword = useCallback(async (payload) => {
    await authApi.changePassword(payload);
  }, []);

  const clearSession = useCallback(() => {
    setState(ANONYMOUS);
  }, []);

  const value = useMemo(
    () => ({
      ...state,
      login,
      logout,
      refreshUser,
      changePassword,
      clearSession,
    }),
    [state, login, logout, refreshUser, changePassword, clearSession]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

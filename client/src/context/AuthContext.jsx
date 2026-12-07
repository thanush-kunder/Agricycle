import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { api, getStoredToken, setStoredToken } from '../services/api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => getStoredToken());
  const [loading, setLoading] = useState(Boolean(getStoredToken()));
  const [authError, setAuthError] = useState('');

  const loadUser = useCallback(async () => {
    const currentToken = getStoredToken();
    if (!currentToken) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      const res = await api.auth.getMe();
      setUser(res.user || res.data || res);
      setAuthError('');
    } catch (err) {
      setStoredToken(null);
      setToken(null);
      setUser(null);
      setAuthError(err.message || 'Session expired');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUser();
  }, [loadUser]);

  const login = async (email, password) => {
    setAuthError('');
    const res = await api.auth.login({ email, password });
    const nextToken = res.token;
    if (!nextToken) throw new Error('Authentication token missing from server response');
    setStoredToken(nextToken);
    setToken(nextToken);
    setUser(res.user || null);
    return res;
  };

  const register = async (payload) => {
    setAuthError('');
    const res = await api.auth.register(payload);
    const nextToken = res.token;
    if (nextToken) {
      setStoredToken(nextToken);
      setToken(nextToken);
      setUser(res.user || null);
    }
    return res;
  };

  const logout = () => {
    setStoredToken(null);
    setToken(null);
    setUser(null);
    setAuthError('');
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        authError,
        isAuthenticated: Boolean(user && token),
        login,
        register,
        logout,
        reloadUser: loadUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

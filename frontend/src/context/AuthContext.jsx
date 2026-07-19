import React, { createContext, useContext, useState, useEffect } from 'react';
import api from '../services/api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(localStorage.getItem('authToken'));
  const [loading, setLoading] = useState(true);

  // Sync token and load user profile
  useEffect(() => {
    if (token) {
      localStorage.setItem('authToken', token);
      api.defaults.headers.common['Authorization'] = `Bearer ${token}`;
      
      setLoading(true);
      // Fetch user profile from backend to verify validity
      api.get('/api/auth/profile')
        .then(response => {
          setUser(response.data.user);
          setLoading(false);
        })
        .catch(error => {
          console.error('Invalid token or network error:', error);
          logout();
          setLoading(false);
        });
    } else {
      localStorage.removeItem('authToken');
      delete api.defaults.headers.common['Authorization'];
      setUser(null);
      setLoading(false);
    }
  }, [token]);

  const login = (newToken) => {
    localStorage.setItem('authToken', newToken);
    api.defaults.headers.common['Authorization'] = `Bearer ${newToken}`;
    setToken(newToken);
    setLoading(true);
  };

  const logout = () => {
    localStorage.removeItem('authToken');
    sessionStorage.clear();
    delete api.defaults.headers.common['Authorization'];
    setToken(null);
    setUser(null);
    const apiBaseUrl = import.meta.env.VITE_API_URL || '';
    window.location.href = `${apiBaseUrl}/api/auth/github`;
  };

  return (
    <AuthContext.Provider value={{ user, token, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

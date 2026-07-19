import axios from 'axios';

/**
 * Global configured Axios client instance.
 * Automatically targets Vite API reverse proxy and injects session headers.
 */
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '', // Uses VITE_API_URL in production, empty string fallback for Vite dev proxy
  timeout: 20000
});

// Request Interceptor: Inject JWT token into header
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('authToken');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
}, (error) => Promise.reject(error));

// Response Interceptor: Catch authorization and session failure events
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      // Session expired or revoked: clear localStorage and reload page to landing screen
      localStorage.removeItem('authToken');
      window.location.href = '/';
    }
    return Promise.reject(error);
  }
);

export default api;

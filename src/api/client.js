import axios from 'axios';

// Base URL comes from a Vite env var so it's easy to point at a different
// backend (e.g. a deployed one) without changing code. Falls back to the
// local dev backend if VITE_API_URL isn't set.
const rawBaseURL =
  import.meta.env.VITE_API_URL ||
  (typeof window !== 'undefined' && window.location.hostname.endsWith('.onrender.com')
    ? 'https://smart-crm-backend-yslw.onrender.com/api'
    : 'http://localhost:5000/api');
const normalizedBase = String(rawBaseURL).trim().replace(/\/+$/, '');
const baseURL = normalizedBase.endsWith('/api') ? normalizedBase : `${normalizedBase}/api`;

const api = axios.create({ baseURL });

// High-Speed In-Memory Client Cache & In-Flight Request Deduplication
const cache = new Map();
const inFlight = new Map();
const CACHE_TTL_MS = 25000; // 25s TTL for lightning-fast tab navigation

export const clearApiCache = () => {
  cache.clear();
  inFlight.clear();
};

// Automatically clear in-memory cache when returning to this browser tab so
// updates entered from the mobile app appear immediately without stale data.
if (typeof window !== 'undefined') {
  window.addEventListener('focus', clearApiCache);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      clearApiCache();
    }
  });
}

// Attach the JWT (if we have one) to every outgoing request.
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('crm_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// If the backend ever says the token is invalid/expired (or signed out by another device),
// automatically attempt refresh-token rotation or log the user out client-side with single-device notice.
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const isLoginOrRefresh =
      error.config?.url?.includes('/auth/login') || error.config?.url?.includes('/auth/refresh');
    const originalRequest = error.config;

    if (error.response?.status === 401 && !isLoginOrRefresh && originalRequest && !originalRequest._retry) {
      const storedRefreshToken = localStorage.getItem('crm_refresh_token');
      if (storedRefreshToken) {
        originalRequest._retry = true;
        try {
          const res = await axios.post(`${baseURL}/auth/refresh`, {
            refreshToken: storedRefreshToken,
          });
          if (res.data?.token) {
            localStorage.setItem('crm_token', res.data.token);
            if (res.data.refreshToken) {
              localStorage.setItem('crm_refresh_token', res.data.refreshToken);
            }
            originalRequest.headers.Authorization = `Bearer ${res.data.token}`;
            return api(originalRequest);
          }
        } catch (refreshErr) {
          // Token refresh failed, expired or reused; proceed to clean session clearance
        }
      }

      const errorMsg = error.response?.data?.message || '';
      if (
        errorMsg.includes('another device') ||
        errorMsg.includes('admin account') ||
        errorMsg.includes('signed out')
      ) {
        try {
          sessionStorage.setItem('crm_session_notice', errorMsg);
        } catch {}
      }
      clearApiCache();
      localStorage.removeItem('crm_token');
      localStorage.removeItem('crm_refresh_token');
      localStorage.removeItem('crm_user');
      if (typeof window !== 'undefined' && !window.location.href.includes('login')) {
        window.location.reload();
      }
    }
    return Promise.reject(error);
  }
);

const originalGet = api.get.bind(api);

api.get = function (url, config = {}) {
  // If explicitly requested to skip cache (e.g. manual refresh button)
  if (config.skipCache) {
    return originalGet(url, config);
  }

  // Token-scoped cache key prevents cross-account cache contamination
  const token = typeof localStorage !== 'undefined' ? (localStorage.getItem('crm_token') || 'anon') : 'anon';
  const tokenPrefix = token.length > 16 ? token.slice(-16) : token;
  const key = `${tokenPrefix}:${url}?${JSON.stringify(config.params || {})}`;

  const cached = cache.get(key);

  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return Promise.resolve(cached.response);
  }

  if (inFlight.has(key)) {
    return inFlight.get(key);
  }

  const promise = originalGet(url, config)
    .then((res) => {
      cache.set(key, { response: res, timestamp: Date.now() });
      inFlight.delete(key);
      return res;
    })
    .catch((err) => {
      inFlight.delete(key);
      throw err;
    });

  inFlight.set(key, promise);
  return promise;
};

// Automatically invalidate cache on data mutations so CRM stays 100% in sync
['post', 'put', 'patch', 'delete'].forEach((method) => {
  const originalMethod = api[method].bind(api);
  api[method] = function (...args) {
    clearApiCache();
    return originalMethod(...args);
  };
});

export default api;

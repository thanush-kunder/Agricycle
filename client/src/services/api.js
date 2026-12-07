const rawBase = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000').replace(/\/+$/, '');
const API_BASE_URL = rawBase.replace(/\/api$/, '');
const TOKEN_KEY = 'agricycle_token';

export function getStoredToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

async function request(endpoint, options = {}) {
  const token = getStoredToken();
  const headers = {
    ...(options.body && !(options.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers,
  });

  let data = null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    data = await response.json();
  } else {
    const text = await response.text();
    if (!response.ok) {
      throw new Error(text || `Request failed with status ${response.status}`);
    }
    return text;
  }

  if (!response.ok || (data && data.success === false)) {
    const message = data?.message || data?.error || `Request failed (${response.status})`;
    throw new Error(message);
  }

  return data;
}

function toQuery(params = {}) {
  const entries = Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '');
  if (!entries.length) return '';
  return `?${new URLSearchParams(entries).toString()}`;
}

export const api = {
  health: () => request('/api/health'),

  auth: {
    register: (payload) =>
      request('/api/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
    login: (payload) =>
      request('/api/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
    getMe: () => request('/api/auth/me'),
  },

  listings: {
    getAll: (params) => request(`/api/listings${toQuery(params)}`),
    getMy: () => request('/api/listings/my'),
    create: (payload) =>
      request('/api/listings', { method: 'POST', body: JSON.stringify(payload) }),
    update: (id, payload) =>
      request(`/api/listings/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
    remove: (id) => request(`/api/listings/${id}`, { method: 'DELETE' }),
  },

  match: {
    getNearby: (params) => request(`/api/match/nearby${toQuery(params)}`),
    getRecommendations: (params) => request(`/api/match/recommendations${toQuery(params)}`),
    getStats: () => request('/api/match/stats'),
  },

  exchanges: {
    create: (payload) =>
      request('/api/exchanges', { method: 'POST', body: JSON.stringify(payload) }),
    getMy: () => request('/api/exchanges/my'),
    updateStatus: (id, status) =>
      request(`/api/exchanges/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    getImpactSummary: () => request('/api/exchanges/impact-summary'),
  },
};

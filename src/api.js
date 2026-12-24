const BASE_URL = '/api';
const CLIENT_ID_KEY = 'ruangaset_client_id';

export function detectPortal() {
  if (typeof window === 'undefined') return 'user';
  const p = window.location.pathname.toLowerCase();
  if (p.startsWith('/owner')) return 'owner';
  if (p.startsWith('/admin')) return 'admin';
  return 'user';
}

function getTokenStorageKey(portal = detectPortal()) {
  return `ruangaset_token_${portal}`;
}

export function getClientId() {
  let id = localStorage.getItem(CLIENT_ID_KEY);
  if (!id) {
    id = `cli-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(CLIENT_ID_KEY, id);
  }
  return id;
}

export function getAuthToken(portal = detectPortal()) {
  return localStorage.getItem(getTokenStorageKey(portal)) || '';
}

export function setAuthToken(token, portal = detectPortal()) {
  const key = getTokenStorageKey(portal);
  if (token) localStorage.setItem(key, token);
  else localStorage.removeItem(key);
}

async function request(path, options = {}) {
  const token = getAuthToken();
  const headers = {
    'Content-Type': 'application/json',
    'X-Client-Id': getClientId(),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const timeoutMs = options.timeoutMs || 9000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let res;
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      cache: 'no-store',
      signal: controller.signal,
      ...options,
      headers: {
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        Pragma: 'no-cache',
        ...headers,
      },
    });
  } catch (fetchErr) {
    if (fetchErr.name === 'AbortError') {
      throw new Error('Koneksi server terlalu lama (> 9 detik). Silakan coba lagi.');
    }
    throw fetchErr;
  } finally {
    clearTimeout(timer);
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Terjadi kesalahan (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export const api = {
  getDashboard: () => request('/dashboard'),

  // Assets
  getAssets: (params = {}) => {
    const query = new URLSearchParams();
    if (params.q) query.set('q', params.q);
    if (params.category && params.category !== 'Semua') query.set('category', params.category);
    if (params.status && params.status !== 'semua') query.set('status', params.status);
    const qs = query.toString();
    return request(`/assets${qs ? `?${qs}` : ''}`);
  },
  getAssetByCode: (code) => request(`/assets/code/${encodeURIComponent(code)}`),
  createAsset: (payload) =>
    request('/assets', { method: 'POST', body: JSON.stringify(payload) }),
  updateAsset: (id, payload) =>
    request(`/assets/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  restockAsset: (id, payload) =>
    request(`/assets/${id}/restock`, { method: 'POST', body: JSON.stringify(payload) }),
  deleteAsset: (id) => request(`/assets/${id}`, { method: 'DELETE' }),

  // Labs
  getLabs: () => request('/labs'),
  createLab: (payload) =>
    request('/labs', { method: 'POST', body: JSON.stringify(payload) }),

  // Requests
  getRequests: (params = {}) => {
    const query = new URLSearchParams();
    if (params.lab_id && params.lab_id !== 'Semua') query.set('lab_id', params.lab_id);
    if (params.status && params.status !== 'Semua') query.set('status', params.status);
    const qs = query.toString();
    return request(`/requests${qs ? `?${qs}` : ''}`);
  },
  createRequest: (payload) =>
    request('/requests', { method: 'POST', body: JSON.stringify(payload) }),
  updateRequestStatus: (id, payload) =>
    request(`/requests/${id}/status`, { method: 'PATCH', body: JSON.stringify(payload) }),

  // Scan deduction
  scanDeduct: (payload) =>
    request('/scan/deduct', { method: 'POST', body: JSON.stringify(payload) }),

  // Logs
  getLogs: (params = {}) => {
    const query = new URLSearchParams();
    if (params.type && params.type !== 'Semua') query.set('type', params.type);
    if (params.q) query.set('q', params.q);
    const qs = query.toString();
    return request(`/logs${qs ? `?${qs}` : ''}`);
  },

  // System Status & Maintenance (dengan timestamp anti-cache untuk aplikasi terinstall Mobile & Laptop)
  getSystemStatus: () => request(`/system/status?_t=${Date.now()}`),
  setMaintenanceMode: (payload) =>
    request('/system/maintenance', { method: 'POST', body: JSON.stringify(payload) }),

  // Auth
  getLockoutStatus: () => request('/auth/lockout-status'),
  getAuthMe: () => request('/auth/me'),
  enterOwnerDirect: () => request('/auth/owner-direct', { method: 'POST' }),
  login: (payload) =>
    request('/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
  logout: () => request('/auth/logout', { method: 'POST' }),

  // Owner: Manage Admins
  getAdmins: () => request('/owner/admins'),
  createAdmin: (payload) =>
    request('/owner/admins', { method: 'POST', body: JSON.stringify(payload) }),
  deleteAdmin: (id) => request(`/owner/admins/${id}`, { method: 'DELETE' }),

  // Admin: Manage Regular Users (Rotasi Pegawai)
  getRegularUsers: () => request('/admin/regular-users'),
  createRegularUser: (payload) =>
    request('/admin/regular-users', { method: 'POST', body: JSON.stringify(payload) }),
  deleteRegularUser: (id) => request(`/admin/regular-users/${id}`, { method: 'DELETE' }),
};

export const ASSET_CATEGORIES = [
  'Elektronik',
  'Alat Gelas & Kimia',
  'Bahan Habis Pakai',
  'Alat Lab Utama',
  'Peralatan Mekanik',
  'Perlengkapan K3',
  'Lainnya',
];

export const ASSET_UNITS = ['Unit', 'Pcs', 'Box', 'Botol', 'Set', 'Pack', 'Meter', 'Liter'];

export function getStockBadge(asset) {
  if (asset.stock === 0) {
    return {
      label: 'Habis',
      className: 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-600/20',
      dot: 'bg-rose-500',
    };
  }
  if (asset.stock <= asset.min_stock) {
    return {
      label: 'Menipis',
      className: 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/20',
      dot: 'bg-amber-500',
    };
  }
  return {
    label: 'Tersedia',
    className: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20',
    dot: 'bg-emerald-500',
  };
}

export function formatDateTime(str) {
  if (!str) return '-';
  const d = new Date(str.replace(' ', 'T'));
  if (Number.isNaN(d.getTime())) return str;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

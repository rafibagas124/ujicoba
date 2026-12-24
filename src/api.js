const BASE_URL = '/api';

async function request(path, options = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Terjadi kesalahan (${res.status})`);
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

  // System Status & Maintenance
  getSystemStatus: () => request('/system/status'),
  setMaintenanceMode: (payload) =>
    request('/system/maintenance', { method: 'POST', body: JSON.stringify(payload) }),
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

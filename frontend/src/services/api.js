import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:5001',
  withCredentials: true, // Required for HttpOnly cookies
  headers: { 'Content-Type': 'application/json' },
});

// Request interceptor to attach Bearer token if present (for cross-domain resilience)
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('wl_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor for consistent error messages
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const message =
      error.response?.data?.message || error.message || 'An unexpected error occurred';
    return Promise.reject(new Error(message));
  }
);

// ── Auth ──────────────────────────────────────────────────────────────────
export const authAPI = {
  register: (data) => api.post('/api/v1/auth/register', data),
  login: (data) => api.post('/api/v1/auth/login', data),
  logout: () => api.post('/api/v1/auth/logout'),
  me: () => api.get('/api/v1/auth/me'),
};

// ── Users ─────────────────────────────────────────────────────────────────
export const usersAPI = {
  getMe: () => api.get('/api/v1/users/me'),
  updateMe: (data) => api.patch('/api/v1/users/me', data),
};

// ── Suppliers ─────────────────────────────────────────────────────────────
export const suppliersAPI = {
  list: (params) => api.get('/api/v1/suppliers', { params }),
  getById: (id) => api.get(`/api/v1/suppliers/${id}`),
};

// ── Products ──────────────────────────────────────────────────────────────
export const productsAPI = {
  list: (params) => api.get('/api/v1/products', { params }),
  getById: (id) => api.get(`/api/v1/products/${id}`),
  myListings: (params) => api.get('/api/v1/products/my/listings', { params }),
  create: (data) => api.post('/api/v1/products', data),
  update: (id, data) => api.patch(`/api/v1/products/${id}`, data),
  deactivate: (id) => api.delete(`/api/v1/products/${id}`),
};

// ── Orders ────────────────────────────────────────────────────────────────
export const ordersAPI = {
  create: (data) => api.post('/api/v1/orders', data),
  list: (params) => api.get('/api/v1/orders', { params }),
  getById: (id) => api.get(`/api/v1/orders/${id}`),
  updateStatus: (id, status) => api.patch(`/api/v1/orders/${id}/status`, { status }),
  reorder: (id) => api.post(`/api/v1/orders/${id}/reorder`),
};

// ── Admin ─────────────────────────────────────────────────────────────────
export const adminAPI = {
  overview: () => api.get('/api/v1/admin/overview'),
  listUsers: (params) => api.get('/api/v1/admin/users', { params }),
  getUserById: (id) => api.get(`/api/v1/admin/users/${id}`),
  updateApproval: (id, data) => api.patch(`/api/v1/admin/users/${id}/approval`, data),
};

// ── Produce Requests & Supply Offers ──────────────────────────────────────
export const requestsAPI = {
  create: (data) => api.post('/api/v1/requests', data),
  myRequests: (params) => api.get('/api/v1/requests/my', { params }),
  openRequests: (params) => api.get('/api/v1/requests/open', { params }),
  getById: (id) => api.get(`/api/v1/requests/${id}`),
  update: (id, data) => api.patch(`/api/v1/requests/${id}`, data),
  cancel: (id) => api.patch(`/api/v1/requests/${id}/cancel`),
  submitOffer: (requestId, data) => api.post(`/api/v1/requests/${requestId}/offers`, data),
  myOffers: (params) => api.get('/api/v1/requests/offers/my', { params }),
  updateOffer: (offerId, data) => api.patch(`/api/v1/requests/offers/${offerId}`, data),
  withdrawOffer: (offerId) => api.patch(`/api/v1/requests/offers/${offerId}/withdraw`),
  sendMessage: (offerId, data) => api.post(`/api/v1/requests/offers/${offerId}/messages`, data),
  rejectOffer: (offerId) => api.patch(`/api/v1/requests/offers/${offerId}/reject`),
  acceptOffer: (offerId, data) => api.post(`/api/v1/requests/offers/${offerId}/accept`, data || {}),
};

// ── Notifications ─────────────────────────────────────────────────────────
export const notificationsAPI = {
  list: () => api.get('/api/v1/notifications'),
  markRead: (id) => api.patch(`/api/v1/notifications/${id}/read`),
  markAllRead: () => api.patch('/api/v1/notifications/read-all'),
};

export default api;

import axios from 'axios';

// Use relative '/' so Vercel proxy forwards /api/* to the backend (avoids CORS)
const BASE_URL = '/';

const PUBLIC_AUTH_PATHS = [
  'api/v1/auth/login',
  'api/v1/auth/register',
  'api/v1/auth/forgot-password',
  'api/v1/auth/reset-password',
  'api/v1/auth/verify-campus',
  'api/v1/auth/check-parent-exist',
  'api/v1/auth/grades',
  'api/v1/auth/classrooms',
];

const api = axios.create({
  baseURL: BASE_URL,
  headers: {
    'Content-Type': 'application/json',
    'X-Domain': 'nilesh',
  },
});

// Request Interceptor: add auth token (except public auth routes) & tenant header
api.interceptors.request.use((config) => {
  const urlStr = String(config.url || '').replace(/^\/+/, '');
  const isPublicAuth = PUBLIC_AUTH_PATHS.some(p => urlStr.startsWith(p));

  if (!isPublicAuth) {
    const token = localStorage.getItem('access_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  }

  // Ensure X-Domain is set to nilesh (or stored override)
  const tenantDomain = localStorage.getItem('tenant_domain') || 'nilesh';
  config.headers['X-Domain'] = tenantDomain;

  return config;
}, (error) => {
  return Promise.reject(error);
});

function checkMaintenanceModeError(error) {
  const status = error?.response?.status;
  const data = error?.response?.data;
  const errorCode = data?.errorCode || data?.detail?.errorCode;
  if (status === 403 && errorCode === 'err_controller_11') {
    const msg =
      data?.message ||
      data?.detail?.message ||
      'The school lunch system is currently undergoing scheduled maintenance. Please try again later.';
    window.dispatchEvent(new CustomEvent('app:maintenance-mode', { detail: { message: msg } }));
    return true;
  }
  return false;
}

// Response Interceptor: handle 403 maintenance mode & 401 token refresh
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    // Global maintenance mode detection (403 err_controller_11)
    if (checkMaintenanceModeError(error)) {
      return Promise.reject(error);
    }

    const originalRequest = error.config;
    if (error.response?.status === 401 && originalRequest && !originalRequest._retry) {
      originalRequest._retry = true;
      const refreshToken = localStorage.getItem('refresh_token');
      if (refreshToken) {
        try {
          const res = await axios.post('/api/v1/auth/refresh', { refresh_token: refreshToken }, {
            headers: { 'X-Domain': localStorage.getItem('tenant_domain') || 'nilesh' }
          });
          if (res.data?.access_token) {
            localStorage.setItem('access_token', res.data.access_token);
            if (res.data?.refresh_token) {
              localStorage.setItem('refresh_token', res.data.refresh_token);
            }
            if (typeof res.data?.isMasterLogin === 'boolean') {
              localStorage.setItem('is_master_login', res.data.isMasterLogin ? 'true' : 'false');
            }
            originalRequest.headers.Authorization = `Bearer ${res.data.access_token}`;
            return api(originalRequest);
          }
        } catch (refreshErr) {
          if (checkMaintenanceModeError(refreshErr)) {
            return Promise.reject(refreshErr);
          }
          localStorage.removeItem('access_token');
          localStorage.removeItem('refresh_token');
          localStorage.removeItem('is_logged_in');
          localStorage.removeItem('is_master_login');
          window.location.href = '/login';
        }
      }
    }
    return Promise.reject(error);
  }
);

/* ==========================================================================
   REQUEST DEDUPLICATION (prevents duplicate simultaneous network requests)
   ========================================================================== */
const inFlightRequests = new Map();

export const dedupeGet = async (url, config) => {
  const key = config && Object.keys(config).length > 0 ? `${url}_${JSON.stringify(config)}` : url;
  if (inFlightRequests.has(key)) {
    return inFlightRequests.get(key);
  }
  const promise = api.get(url, config)
    .then(res => res.data)
    .finally(() => {
      inFlightRequests.delete(key);
    });
  inFlightRequests.set(key, promise);
  return promise;
};

/* ==========================================================================
   AUTHENTICATION & PROFILE APIs
   ========================================================================== */
export const loginApi = async ({ login, password, remember = 0 }) => {
  const payload = {
    login,
    password,
    remember: remember ? 1 : 0,
  };
  const response = await api.post('api/v1/auth/login', payload);
  return response.data;
};

export const forgotPasswordApi = async (email) => {
  const response = await api.post('api/v1/auth/forgot-password', { email });
  return response.data;
};

export const resetPasswordApi = async ({ token, newPassword, confirmPassword }) => {
  const response = await api.post('api/v1/auth/reset-password', {
    token,
    newPassword,
    confirmPassword,
  });
  return response.data;
};

export const verifyCampusApi = async (campusCode) => {
  const response = await api.post('api/v1/auth/verify-campus', { campusCode });
  return response.data;
};

export const checkParentExistApi = async (emailId) => {
  const response = await api.post('api/v1/auth/check-parent-exist', { emailId });
  return response.data;
};

export const getGradesApi = async (campusId) => {
  const response = await api.get(`api/v1/auth/grades?campusId=${campusId}`);
  return response.data;
};

export const getClassroomsApi = async (gradeId, campusId) => {
  const response = await api.get(`api/v1/auth/classrooms?gradeId=${gradeId}&campusId=${campusId}`);
  return response.data;
};

export const registerApi = async (data) => {
  const response = await api.post('api/v1/auth/register', data);
  return response.data;
};

export const getProfileApi = async () => {
  return dedupeGet('api/v1/parents/profile');
};

export const updateProfileApi = async (data) => {
  const response = await api.put('api/v1/parents/profile', data);
  return response.data;
};

export const changePasswordApi = async (data) => {
  const response = await api.post('api/v1/parents/change-password', data);
  return response.data;
};

/* ==========================================================================
   LOOKUPS — PROGRAMS & DRINKS
   ========================================================================== */
export const getProgramsApi = async (campusId, showOpenToAll = true) => {
  const params = {};
  if (campusId !== undefined && campusId !== null && campusId !== '') {
    params.campusId = campusId;
  }
  if (showOpenToAll !== undefined) {
    params.showOpenToAll = showOpenToAll;
  }
  return dedupeGet('api/v1/config/programs', { params });
};

export const getDrinksApi = async () => {
  return dedupeGet('api/v1/config/drinks');
};

/* ==========================================================================
   ADS APIs
   ========================================================================== */
export const getAdsDisplayApi = async (campusId) => {
  const params = {};
  if (campusId !== undefined && campusId !== null && campusId !== '') {
    params.campusId = campusId;
  }
  const response = await api.get('api/v1/ads/display', { params });
  return response.data;
};

export const trackAdViewApi = async (adId) => {
  const response = await api.post(`api/v1/ads/${adId}/view`);
  return response.data;
};

export const trackAdClickApi = async (adId) => {
  const response = await api.post(`api/v1/ads/${adId}/click`);
  return response.data;
};

/* ==========================================================================
   NOTIFICATIONS APIs
   ========================================================================== */
export const getNotificationsApi = async (mode = 'all') => {
  const response = await api.get('api/v1/notifications', { params: { mode } });
  return response.data;
};

export const getNotificationDetailApi = async (notificationId) => {
  const response = await api.get(`api/v1/notifications/${notificationId}`);
  return response.data;
};

export const dismissNotificationApi = async (notificationId) => {
  const response = await api.post(`api/v1/notifications/${notificationId}/dismiss`);
  return response.data;
};

export const dismissNotificationsBulkApi = async (ids) => {
  const response = await api.post('api/v1/notifications/dismiss', { ids });
  return response.data;
};

/* ==========================================================================
   CHILDREN MANAGEMENT APIs
   ========================================================================== */
export const getChildrenApi = async () => {
  const response = await api.get('api/v1/children');
  return response.data;
};

export const getChildByIdApi = async (childId) => {
  const response = await api.get(`api/v1/children/${childId}`);
  return response.data;
};

export const addChildApi = async (data) => {
  const response = await api.post('api/v1/children', data);
  return response.data;
};

export const updateChildApi = async (childId, data) => {
  const response = await api.put(`api/v1/children/${childId}`, data);
  return response.data;
};

export const moveChildApi = async (childId, data) => {
  const response = await api.post(`api/v1/children/${childId}/move`, data);
  return response.data;
};

export const deleteChildApi = async (childId) => {
  const response = await api.delete(`api/v1/children/${childId}`);
  return response.data;
};

/* ==========================================================================
   ORDERS & CART APIs
   ========================================================================== */
export const getOrdersApi = async (params) => {
  return dedupeGet('api/v1/orders', params ? { params } : undefined);
};

export const getOrderDetailsApi = async (orderId) => {
  const response = await api.get(`api/v1/orders/${orderId}`);
  return response.data;
};

export const cancelOrderApi = async (orderId) => {
  const response = await api.post(`api/v1/orders/${orderId}/cancel`);
  return response.data;
};

export const getCartApi = async () => {
  return dedupeGet('api/v1/orders/cart');
};

export const deleteCartItemApi = async (orderId) => {
  const cleanId = typeof orderId === 'object' && orderId !== null ? (orderId.orderId || orderId.id) : orderId;
  const response = await api.delete(`api/v1/orders/cart/${cleanId}`);
  return response.data;
};

export const calculateTotalApi = async (data) => {
  const response = await api.post('api/v1/orders/calculate-total', data);
  return response.data;
};

export const validateOrdersApi = async (data) => {
  const response = await api.post('api/v1/orders/validate', data);
  return response.data;
};

export const createOrderApi = async (data) => {
  const payload = { ...data };
  if (!payload.typeId && payload.childId) {
    payload.typeId = parseInt(payload.childId, 10);
  }
  if (payload.type === undefined || payload.type === null) {
    payload.type = 5;
  }
  if (typeof payload.notes === 'string' && payload.notes.length > 250) {
    payload.notes = payload.notes.slice(0, 250);
  }
  const response = await api.post('api/v1/orders', payload);
  return response.data;
};

/* ==========================================================================
   CREDITS & WALLET APIs
   ========================================================================== */
export const getCreditBalanceApi = async () => {
  const response = await api.get('api/v1/credits/balance');
  return response.data;
};

export const getCreditHistoryApi = async () => {
  const response = await api.get('api/v1/credits/history');
  return response.data;
};

export const createDraftCreditApi = async (data) => {
  const response = await api.post('api/v1/credits', { ...data, isDraft: 1 });
  return response.data;
};

export const topupCreditApi = async (data) => {
  const response = await api.post('api/v1/payments/topup', data);
  return response.data;
};

/* ==========================================================================
   DASHBOARD APIs
   ========================================================================== */
export const getDashboardSummaryApi = async () => {
  return dedupeGet('api/v1/dashboard/summary');
};

/* ==========================================================================
   MENUS APIs (Cached in-memory to prevent repeated redundant network requests)
   ========================================================================== */
const menusCache = new Map();

export const clearMenusCache = () => {
  menusCache.clear();
};

export const getMenusApi = async (forceRefresh = false) => {
  const cacheKey = 'menus_all';
  if (!forceRefresh && menusCache.has(cacheKey)) {
    return menusCache.get(cacheKey);
  }
  const data = await dedupeGet('api/v1/menus');
  menusCache.set(cacheKey, data);
  return data;
};

export const getMenusForChildApi = async (childId, forceRefresh = false) => {
  const cacheKey = `menus_child_${childId}`;
  if (!forceRefresh && menusCache.has(cacheKey)) {
    return menusCache.get(cacheKey);
  }
  const data = await dedupeGet(`api/v1/menus?childId=${childId}`);
  menusCache.set(cacheKey, data);
  return data;
};

export const getMenuDetailApi = async (menuId, childId, forceRefresh = false) => {
  const cacheKey = `menu_detail_${menuId}_${childId}`;
  if (!forceRefresh && menusCache.has(cacheKey)) {
    return menusCache.get(cacheKey);
  }
  const data = await dedupeGet(`api/v1/menus/${menuId}?childId=${childId}`);
  menusCache.set(cacheKey, data);
  return data;
};

export const getOrderedDatesApi = async (childId, menuId) => {
  return dedupeGet(`api/v1/orders/date-history?childId=${childId}&menuId=${menuId}`);
};

/* ==========================================================================
   CHECKOUT & PAYMENT GATEWAYS APIs
   ========================================================================== */
export const checkoutApi = async (data) => {
  const payload = { ...data };
  if (typeof payload.notes === 'string' && payload.notes.length > 250) {
    payload.notes = payload.notes.slice(0, 250);
  }
  const response = await api.post('api/v1/orders/checkout', payload);
  return response.data;
};

export const getPaymentGatewaysApi = async (campusId) => {
  const url = campusId ? `api/v1/payments/gateways?campusId=${campusId}` : 'api/v1/payments/gateways';
  const response = await api.get(url);
  return response.data;
};

export const getSavedCardsApi = async () => {
  const response = await api.get('api/v1/payments/saved-cards');
  return response.data;
};

export const addSavedCardApi = async (data) => {
  const response = await api.post('api/v1/payments/saved-cards', data);
  return response.data;
};

export const setDefaultSavedCardApi = async (cardId) => {
  const response = await api.post(`api/v1/payments/saved-cards/${cardId}/default`);
  return response.data;
};

export const deleteSavedCardApi = async (cardId) => {
  const response = await api.delete(`api/v1/payments/saved-cards/${cardId}`);
  return response.data;
};

export const paypalCompleteApi = async (data) => {
  const response = await api.post('api/v1/payments/paypal/complete', data);
  return response.data;
};

export const cloverCompleteApi = async (data) => {
  const response = await api.post('api/v1/payments/clover/complete', data);
  return response.data;
};

/* ==========================================================================
   LUNCH CARD APIs
   ========================================================================== */
export const getLunchCardApi = async (intervalTypeOrParams = 1, twoColumns = true) => {
  if (typeof intervalTypeOrParams === 'object' && intervalTypeOrParams !== null) {
    const response = await api.get('api/v1/reports/lunch-card', { params: intervalTypeOrParams });
    return response.data;
  }
  const response = await api.get(`api/v1/reports/lunch-card?intervalType=${intervalTypeOrParams}&twoColumns=${twoColumns}`);
  return response.data;
};

/* ==========================================================================
   SUPPORT APIs
   ========================================================================== */
export const submitSupportRequestApi = async (data) => {
  const response = await api.post('api/v1/support/request', data);
  return response.data;
};

export default api;

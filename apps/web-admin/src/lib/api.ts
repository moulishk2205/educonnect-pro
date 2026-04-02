import axios from 'axios';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

export const api = axios.create({
  baseURL: API_BASE,
  withCredentials: true,
});

// Attach access token from localStorage on each request
api.interceptors.request.use((config) => {
  if (typeof window !== 'undefined') {
    const token = localStorage.getItem('accessToken');
    if (token) config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Auto-refresh on 401
api.interceptors.response.use(
  (r) => r,
  async (err) => {
    const config = err.config as any;
    if (err.response?.status === 401 && !config._retry) {
      config._retry = true;
      try {
        const { data } = await axios.post(`${API_BASE}/auth/refresh`, {}, { withCredentials: true });
        localStorage.setItem('accessToken', data.data.accessToken);
        config.headers.Authorization = `Bearer ${data.data.accessToken}`;
        return api(config);
      } catch (refreshErr) {
        localStorage.removeItem('accessToken');
        window.location.href = '/login';
        return Promise.reject(refreshErr);
      }
    }
    return Promise.reject(err);
  }
);

// ── Typed API helpers ──────────────────────────────────────────────────────

export const authApi = {
  login: (body: { email: string; password: string; schoolCode: string }) => api.post('/auth/login', body),
  me: () => api.get('/auth/me'),
  logout: () => api.post('/auth/logout'),
};

export const analyticsApi = {
  dashboard: () => api.get('/analytics/dashboard'),
  engagement: () => api.get('/analytics/engagement'),
};

export const studentsApi = {
  list: (params?: Record<string, string | number>) => api.get('/admin/students', { params }),
  create: (body: unknown) => api.post('/admin/students', body),
  update: (id: string, body: unknown) => api.put(`/admin/students/${id}`, body),
  remove: (id: string) => api.delete(`/admin/students/${id}`),
  promote: (body: { fromSectionId: string; toSectionId: string }) => api.post('/admin/students/promote', body),
};

export const teachersApi = {
  list: () => api.get('/admin/teachers'),
  create: (body: unknown) => api.post('/admin/teachers', body),
  update: (id: string, body: unknown) => api.put(`/admin/teachers/${id}`, body),
  remove: (id: string) => api.delete(`/admin/teachers/${id}`),
};

export const classesApi = {
  list: () => api.get('/admin/classes'),
  subjects: (classId?: string) => api.get('/admin/subjects', { params: { classId } }),
};

export const attendanceApi = {
  classReport: (sectionId: string, params?: Record<string, string>) => api.get(`/academic/attendance/class/${sectionId}`, { params }),
  report: (params?: Record<string, string>) => api.get('/academic/attendance/report', { params }),
};

export const transportApi = {
  fleet: () => api.get('/transport/fleet/live'),
  routes: () => api.get('/transport/routes'),
  buses: () => api.get('/transport/buses'),
};

export const feesApi = {
  structures: () => api.get('/finance/fee-structure'),
  report: (params?: Record<string, string>) => api.get('/finance/fees/report', { params }),
  studentLedger: (studentId: string) => api.get(`/finance/fees/student/${studentId}`),
};

export const announcementsApi = {
  list: (params?: Record<string, string | number>) => api.get('/communication/announcements', { params }),
  create: (body: unknown) => api.post('/communication/announcements', body),
};

export const reportsApi = {
  list: () => api.get('/reporting/reports'),
  request: (body: unknown) => api.post('/reporting/reports/request', body),
  status: (jobId: string) => api.get(`/reporting/reports/${jobId}/status`),
};

export const schoolApi = {
  get: () => api.get('/admin/school'),
  update: (body: unknown) => api.put('/admin/school', body),
};

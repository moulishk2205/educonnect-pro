import axios from 'axios';
import { API_URL } from '../constants/theme';
import { useAuthStore } from '../stores/authStore';

export const apiClient = axios.create({ baseURL: API_URL, timeout: 15000 });

// Token refresh on 401
apiClient.interceptors.response.use(
  (r) => r,
  async (err) => {
    if (err.response?.status === 401 && !err.config._retry) {
      err.config._retry = true;
      const refreshed = await useAuthStore.getState().refreshToken();
      if (refreshed) {
        err.config.headers.Authorization = `Bearer ${useAuthStore.getState().accessToken}`;
        return apiClient(err.config);
      }
    }
    return Promise.reject(err);
  }
);

// ── Auth ─────────────────────────────────────────────────────────────────────
export const authApi = {
  login: (body: { email: string; password: string; schoolCode: string }) => apiClient.post('/auth/login', body),
  sendOtp: (body: { phone: string; schoolCode: string }) => apiClient.post('/auth/login/otp', body),
  verifyOtp: (body: { phone: string; otp: string; schoolCode: string }) => apiClient.post('/auth/login/otp/verify', body),
  logout: () => apiClient.post('/auth/logout'),
  me: () => apiClient.get('/auth/me'),
};

// ── Academic ──────────────────────────────────────────────────────────────────
export const academicApi = {
  homework: (sectionId: string) => apiClient.get(`/academic/homework/class/${sectionId}`),
  studentHomework: (studentId: string) => apiClient.get(`/academic/homework/student/${studentId}`),
  attendance: (studentId: string, params?: { month: number; year: number }) =>
    apiClient.get(`/academic/attendance/student/${studentId}`, { params }),
  timetable: (classId: string) => apiClient.get(`/academic/timetable/class/${classId}`),
  calendar: () => apiClient.get('/academic/calendar'),
  marks: (studentId: string) => apiClient.get(`/academic/marks/student/${studentId}`),
  requestLeave: (body: unknown) => apiClient.post('/academic/leave', body),
  announcements: () => apiClient.get('/communication/announcements'),
};

// ── Transport ─────────────────────────────────────────────────────────────────
export const transportApi = {
  busLocation: (busId: string) => apiClient.get(`/transport/buses/${busId}/location`),
};

// ── Finance ───────────────────────────────────────────────────────────────────
export const financeApi = {
  studentFees: (studentId: string) => apiClient.get(`/finance/fees/student/${studentId}`),
  initiatePayment: (feeId: string) => apiClient.post('/finance/payments/initiate', { feeId }),
};

// ── Notifications ─────────────────────────────────────────────────────────────
export const notificationsApi = {
  registerToken: (token: string) => apiClient.post('/communication/notifications/token', { token }),
};

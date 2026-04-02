import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { MMKV } from 'react-native-mmkv';

const storage = new MMKV({ id: 'teacher-auth' });

const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

export const apiClient = axios.create({ baseURL: API_URL, timeout: 15000 });

// ── Types ──────────────────────────────────────────────────────────────────────
interface RetryableRequest extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

interface RefreshResponse {
  data: {
    accessToken: string;
  };
}

// ── Request interceptor — attach access token ──────────────────────────────────
apiClient.interceptors.request.use((config) => {
  const token = storage.getString('accessToken');
  if (token) {
    config.headers.set('Authorization', `Bearer ${token}`);
  }
  return config;
});

// ── Response interceptor — silent token refresh on 401 ────────────────────────
apiClient.interceptors.response.use(
  (response) => response,
  async (err: AxiosError) => {
    const config = err.config as RetryableRequest | undefined;

    if (err.response?.status === 401 && config && !config._retry) {
      config._retry = true;
      try {
        const { data } = await axios.post<RefreshResponse>(
          `${API_URL}/auth/refresh`,
          {},
          { withCredentials: true },
        );
        const newToken = data.data.accessToken;
        storage.set('accessToken', newToken);
        config.headers.set('Authorization', `Bearer ${newToken}`);
        return apiClient(config);
      } catch (refreshErr) {
        storage.delete('accessToken');
        return Promise.reject(refreshErr);
      }
    }

    return Promise.reject(err);
  },
);

// ── Teacher API helpers ────────────────────────────────────────────────────────
export const teacherApi = {
  login: (body: { email: string; password: string; schoolCode: string }) =>
    apiClient.post('/auth/login', body),

  me: () => apiClient.get('/auth/me'),

  logout: () => apiClient.post('/auth/logout'),

  myClasses: () => apiClient.get('/admin/teachers'),

  students: (sectionId: string) =>
    apiClient.get(`/admin/students?sectionId=${sectionId}&limit=100`),

  markAttendance: (body: unknown) => apiClient.post('/academic/attendance', body),

  myHomework: (sectionId: string) =>
    apiClient.get(`/academic/homework/class/${sectionId}`),

  postHomework: (body: unknown) => apiClient.post('/academic/homework', body),

  getPresignedUrl: (homeworkId: string, contentType: string) =>
    apiClient.post('/academic/homework/upload-url', { homeworkId, contentType }),

  bulkSaveMarks: (body: unknown) => apiClient.post('/academic/marks/bulk', body),

  announcements: () => apiClient.get('/communication/announcements'),

  sendMessage: (body: unknown) => apiClient.post('/communication/messages', body),

  messages: (userId: string) =>
    apiClient.get(`/communication/messages/thread/${userId}`),

  registerFcm: (token: string) =>
    apiClient.post('/communication/notifications/token', { token }),
};
import { api } from '../../../lib/apiClient.js';

export const authApi = {
  login(credentials) {
    return api.post('/auth/login', credentials);
  },
  refresh() {
    return api.post('/auth/refresh');
  },
  logout() {
    return api.post('/auth/logout');
  },
  me() {
    return api.get('/users/me');
  },
  changePassword(payload) {
    return api.patch('/users/me/password', payload);
  },
};

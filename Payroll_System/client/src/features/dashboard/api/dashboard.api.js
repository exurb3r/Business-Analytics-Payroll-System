import { api } from '../../../lib/apiClient.js';

export const dashboardApi = {
  me() {
    return api.get('/dashboard/me');
  },
  admin(params) {
    return api.get('/dashboard/admin', { params });
  },
};

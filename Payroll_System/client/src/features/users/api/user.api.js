import { api } from '../../../lib/apiClient.js';

export const userApi = {
  list(params) {
    return api.getList('/users', { params });
  },
  create(body) {
    return api.post('/users', body);
  },
  updateRole(id, role) {
    return api.patch(`/users/${id}/role`, { role });
  },
  updateStatus(id, isActive) {
    return api.patch(`/users/${id}/status`, { isActive });
  },
};

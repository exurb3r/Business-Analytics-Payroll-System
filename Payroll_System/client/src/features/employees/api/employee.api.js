import { api } from '../../../lib/apiClient.js';

export const employeeApi = {
  me() {
    return api.get('/employees/me');
  },
  updateMe(body) {
    return api.patch('/employees/me', body);
  },
  list(params) {
    return api.getList('/employees', { params });
  },
  get(id) {
    return api.get(`/employees/${id}`);
  },
  create(body) {
    return api.post('/employees', body);
  },
  update(id, body) {
    return api.patch(`/employees/${id}`, body);
  },
  revealBank(id) {
    return api.get(`/employees/${id}/bank`);
  },
};

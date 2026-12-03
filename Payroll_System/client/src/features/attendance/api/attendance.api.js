import { api } from '../../../lib/apiClient.js';

export const attendanceApi = {
  listMine(params) {
    return api.getList('/attendance/me', { params });
  },
  submitMine(body) {
    return api.post('/attendance/me', body);
  },
  updateMine(id, body) {
    return api.patch(`/attendance/me/${id}`, body);
  },
  list(params) {
    return api.getList('/attendance', { params });
  },
  create(body) {
    return api.post('/attendance', body);
  },
  override(id, body) {
    return api.patch(`/attendance/${id}`, body);
  },
  approve(id) {
    return api.patch(`/attendance/${id}/approve`, {});
  },
  reject(id, note) {
    return api.patch(`/attendance/${id}/reject`, { note });
  },
};

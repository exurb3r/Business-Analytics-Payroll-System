import { api } from '../../../lib/apiClient.js';

export const settingsApi = {
  list(asOf) {
    return api.get('/settings', { params: asOf ? { asOf } : undefined });
  },
  get(key, asOf) {
    return api.get(`/settings/${key}`, { params: asOf ? { asOf } : undefined });
  },
  update(key, body) {
    return api.patch(`/settings/${key}`, body);
  },
  holidays(year) {
    return api.get('/calendar/holidays', { params: { year } });
  },
};

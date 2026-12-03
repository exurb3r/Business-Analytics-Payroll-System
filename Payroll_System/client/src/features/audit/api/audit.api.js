import { api } from '../../../lib/apiClient.js';

export const auditApi = {
  list(params) {
    return api.getList('/audit', { params });
  },
};

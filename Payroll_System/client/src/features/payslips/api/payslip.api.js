import { env } from '../../../config/env.js';
import { api } from '../../../lib/apiClient.js';

export const payslipApi = {
  list(params) {
    return api.getList('/payslips', { params });
  },
  listMine(params) {
    return api.getList('/payslips/me', { params });
  },
  get(id) {
    return api.get(`/payslips/${id}`);
  },
  pdfUrl(id) {
    return `${env.apiBaseUrl}/payslips/${id}/pdf`;
  },
};

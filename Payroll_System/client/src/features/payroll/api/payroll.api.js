import { api } from '../../../lib/apiClient.js';

export const payrollApi = {
  listPeriods(params) {
    return api.getList('/pay-periods', { params });
  },
  getPeriod(id) {
    return api.get(`/pay-periods/${id}`);
  },
  createPeriod(body) {
    return api.post('/pay-periods', body);
  },
  updatePeriod(id, body) {
    return api.patch(`/pay-periods/${id}`, body);
  },

  listRuns(params) {
    return api.getList('/payroll/runs', { params });
  },
  getRun(runId) {
    return api.get(`/payroll/runs/${runId}`);
  },
  createRun(periodId) {
    return api.post('/payroll/runs', { periodId });
  },
  calculateRun(runId) {
    return api.post(`/payroll/runs/${runId}/calculate`, {});
  },
  approveRun(runId) {
    return api.post(`/payroll/runs/${runId}/approve`, {});
  },
  payRun(runId) {
    return api.post(`/payroll/runs/${runId}/pay`, {});
  },
  listRunPayslips(runId, params) {
    return api.getList(`/payroll/runs/${runId}/payslips`, { params });
  },

  listAdjustments(params) {
    return api.getList('/payroll/adjustments', { params });
  },
  createAdjustment(body) {
    return api.post('/payroll/adjustments', body);
  },
  cancelAdjustment(id) {
    return api.patch(`/payroll/adjustments/${id}/cancel`, {});
  },
};

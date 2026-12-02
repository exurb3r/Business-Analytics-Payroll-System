import * as service from './payslip.service.js';
import { renderPayslipPdf } from './payslip.pdf.js';
import { sendData, sendList } from '../../shared/http/respond.js';

export async function listMine(req, res) {
  const result = await service.listMine(req.user, req.validated.query);
  sendList(res, result.items, result.meta);
}

export async function list(req, res) {
  const result = await service.listAll(req.validated.query);
  sendList(res, result.items, result.meta);
}

export async function listRun(req, res) {
  const result = await service.listForRun(
    req.validated.params.runId,
    req.validated.query
  );
  sendList(res, result.items, result.meta);
}

export async function getOne(req, res) {
  sendData(res, await service.getPayslip(req.validated.params.id, req.user));
}

export async function pdf(req, res) {
  const slip = await service.getPayslipForPdf(
    req.validated.params.id,
    req.user
  );
  try {
    renderPayslipPdf(res, slip);
  } catch (error) {
    if (!res.headersSent) throw error;
    res.destroy(error);
  }
}

import * as service from './audit.service.js';
import { sendList } from '../../shared/http/respond.js';

export async function list(req, res) {
  const result = await service.listAuditLogs(req.validated.query);
  sendList(res, result.items, result.meta);
}

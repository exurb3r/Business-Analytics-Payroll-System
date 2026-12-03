import * as service from './dashboard.service.js';
import { sendData } from '../../shared/http/respond.js';

export async function me(req, res) {
  sendData(res, await service.getEmployeeDashboard(req.user));
}

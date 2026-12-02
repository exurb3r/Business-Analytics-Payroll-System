import * as service from './adjustment.service.js';
import { requestActor } from '../../middleware/authenticate.js';
import { sendData, sendList } from '../../shared/http/respond.js';

export async function list(req, res) {
  const result = await service.listAdjustments(req.validated.query);
  sendList(res, result.items, result.meta);
}

export async function create(req, res) {
  sendData(
    res,
    await service.createAdjustment(req.validated.body, requestActor(req)),
    201
  );
}

export async function cancel(req, res) {
  sendData(
    res,
    await service.cancelAdjustment(req.validated.params.id, requestActor(req))
  );
}

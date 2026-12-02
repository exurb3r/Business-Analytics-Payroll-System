import * as service from './payPeriod.service.js';
import { requestActor } from '../../middleware/authenticate.js';
import { sendData, sendList } from '../../shared/http/respond.js';

export async function list(req, res) {
  sendList(res, await service.listPayPeriods(req.validated.query), undefined);
}

export async function getOne(req, res) {
  sendData(res, await service.getPayPeriod(req.validated.params.id));
}

export async function create(req, res) {
  sendData(
    res,
    await service.createPayPeriod(req.validated.body, requestActor(req)),
    201
  );
}

export async function update(req, res) {
  sendData(
    res,
    await service.updatePayPeriod(
      req.validated.params.id,
      req.validated.body,
      requestActor(req)
    )
  );
}

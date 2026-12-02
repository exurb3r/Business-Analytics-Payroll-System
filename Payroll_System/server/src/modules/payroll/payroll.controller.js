import * as service from './payrollRun.service.js';
import { requestActor } from '../../middleware/authenticate.js';
import { sendData, sendList } from '../../shared/http/respond.js';

export async function list(req, res) {
  const result = await service.listRuns(req.validated.query);
  sendList(res, result.items, result.meta);
}

export async function create(req, res) {
  sendData(
    res,
    await service.createRun(req.validated.body, requestActor(req)),
    201
  );
}

export async function getOne(req, res) {
  sendData(res, await service.getRun(req.validated.params.runId));
}

export async function calculate(req, res) {
  sendData(
    res,
    await service.calculateRun({
      runId: req.validated.params.runId,
      actor: requestActor(req),
    })
  );
}

export async function approve(req, res) {
  sendData(
    res,
    await service.approveRun(req.validated.params.runId, requestActor(req))
  );
}

export async function pay(req, res) {
  sendData(
    res,
    await service.payRun(req.validated.params.runId, requestActor(req))
  );
}

import * as attendanceService from './attendance.service.js';
import { requestActor } from '../../middleware/authenticate.js';
import { sendData, sendList } from '../../shared/http/respond.js';

export async function listMine(req, res) {
  const result = await attendanceService.listMine(
    req.user,
    req.validated.query
  );
  sendList(res, result.items, result.meta);
}

export async function submitMine(req, res) {
  const result = await attendanceService.submitOwn(
    req.user,
    req.validated.body
  );
  sendData(res, result.record, result.created ? 201 : 200);
}

export async function updateMine(req, res) {
  const record = await attendanceService.updateOwn(
    req.user,
    req.validated.params.id,
    req.validated.body
  );
  sendData(res, record);
}

export async function list(req, res) {
  const result = await attendanceService.listAll(req.validated.query);
  sendList(res, result.items, result.meta);
}

export async function create(req, res) {
  const record = await attendanceService.createForEmployee(
    req.validated.body,
    requestActor(req)
  );
  sendData(res, record, 201);
}

export async function override(req, res) {
  const record = await attendanceService.override(
    req.validated.params.id,
    req.validated.body,
    requestActor(req)
  );
  sendData(res, record);
}

export async function approve(req, res) {
  const record = await attendanceService.approve(
    req.validated.params.id,
    requestActor(req)
  );
  sendData(res, record);
}

export async function reject(req, res) {
  const record = await attendanceService.reject(
    req.validated.params.id,
    req.validated.body.note,
    requestActor(req)
  );
  sendData(res, record);
}

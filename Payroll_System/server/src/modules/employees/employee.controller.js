import * as employeeService from './employee.service.js';
import { requestActor } from '../../middleware/authenticate.js';
import { sendData, sendList } from '../../shared/http/respond.js';

export async function list(req, res) {
  const result = await employeeService.listEmployees(req.validated.query);
  sendList(res, result.items, result.meta);
}

export async function create(req, res) {
  const employee = await employeeService.createEmployee(
    req.validated.body,
    requestActor(req)
  );
  sendData(res, employee, 201);
}

export async function getOne(req, res) {
  sendData(res, await employeeService.getEmployee(req.validated.params.id));
}

export async function update(req, res) {
  const employee = await employeeService.updateEmployee(
    req.validated.params.id,
    req.validated.body,
    requestActor(req)
  );
  sendData(res, employee);
}

export async function revealBank(req, res) {
  res.set('Cache-Control', 'no-store');
  const bank = await employeeService.revealBank(
    req.validated.params.id,
    requestActor(req)
  );
  sendData(res, bank);
}

export async function me(req, res) {
  sendData(res, await employeeService.getMyProfile(req.user.employeeId));
}

export async function updateMe(req, res) {
  const employee = await employeeService.updateMyContact(
    req.user.employeeId,
    req.validated.body,
    requestActor(req)
  );
  sendData(res, employee);
}

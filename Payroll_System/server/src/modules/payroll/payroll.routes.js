import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { ROLES } from '../../shared/constants/roles.js';
import * as controller from './payroll.controller.js';
import * as payslipController from '../payslips/payslip.controller.js';
import adjustmentRoutes from './adjustment.routes.js';
import {
  createRunSchema,
  listRunsQuerySchema,
  runIdParams,
  runPayslipsQuerySchema,
} from './payroll.validation.js';

const router = Router();

router.use(authenticate, authorize(ROLES.ADMIN));

router.use('/adjustments', adjustmentRoutes);

router.get('/runs', validate({ query: listRunsQuerySchema }), controller.list);
router.post('/runs', validate({ body: createRunSchema }), controller.create);
router.get(
  '/runs/:runId/payslips',
  validate({ params: runIdParams, query: runPayslipsQuerySchema }),
  payslipController.listRun
);
router.get('/runs/:runId', validate({ params: runIdParams }), controller.getOne);
router.post(
  '/runs/:runId/calculate',
  validate({ params: runIdParams }),
  controller.calculate
);
router.post(
  '/runs/:runId/approve',
  validate({ params: runIdParams }),
  controller.approve
);
router.post(
  '/runs/:runId/pay',
  validate({ params: runIdParams }),
  controller.pay
);

export default router;

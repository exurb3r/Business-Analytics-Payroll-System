import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { ROLES } from '../../shared/constants/roles.js';
import * as controller from './payslip.controller.js';
import {
  adminPayslipQuerySchema,
  payslipIdParams,
  selfPayslipQuerySchema,
} from './payslip.validation.js';

const router = Router();

router.use(authenticate);

// /me and /:id/pdf stay before the admin list.
router.get(
  '/me',
  validate({ query: selfPayslipQuerySchema }),
  controller.listMine
);
router.get(
  '/:id/pdf',
  validate({ params: payslipIdParams }),
  controller.pdf
);
router.get('/:id', validate({ params: payslipIdParams }), controller.getOne);

router.use(authorize(ROLES.ADMIN));
router.get(
  '/',
  validate({ query: adminPayslipQuerySchema }),
  controller.list
);

export default router;

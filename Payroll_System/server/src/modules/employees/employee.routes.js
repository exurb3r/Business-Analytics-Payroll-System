import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { ROLES } from '../../shared/constants/roles.js';
import * as controller from './employee.controller.js';
import {
  createEmployeeSchema,
  employeeIdParams,
  listEmployeesQuery,
  updateEmployeeSchema,
  updateOwnContactSchema,
} from './employee.validation.js';

const router = Router();

router.use(authenticate);

// Self routes must be registered before /:id (CR-2).
router.get('/me', controller.me);
router.patch('/me', validate({ body: updateOwnContactSchema }), controller.updateMe);

router.use(authorize(ROLES.ADMIN));

router.get('/', validate({ query: listEmployeesQuery }), controller.list);
router.post('/', validate({ body: createEmployeeSchema }), controller.create);
router.get(
  '/:id/bank',
  validate({ params: employeeIdParams }),
  controller.revealBank
);
router.get('/:id', validate({ params: employeeIdParams }), controller.getOne);
router.patch(
  '/:id',
  validate({ params: employeeIdParams, body: updateEmployeeSchema }),
  controller.update
);

export default router;

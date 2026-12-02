import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { ROLES } from '../../shared/constants/roles.js';
import * as controller from './payPeriod.controller.js';
import {
  createPayPeriodSchema,
  listPayPeriodsQuerySchema,
  payPeriodIdParams,
  updatePayPeriodSchema,
} from './payPeriod.validation.js';

const router = Router();

router.use(authenticate, authorize(ROLES.ADMIN));

router.get('/', validate({ query: listPayPeriodsQuerySchema }), controller.list);
router.post('/', validate({ body: createPayPeriodSchema }), controller.create);
router.get('/:id', validate({ params: payPeriodIdParams }), controller.getOne);
router.patch(
  '/:id',
  validate({ params: payPeriodIdParams, body: updatePayPeriodSchema }),
  controller.update
);

export default router;

import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { ROLES } from '../../shared/constants/roles.js';
import * as controller from './adjustment.controller.js';
import {
  adjustmentIdParams,
  createAdjustmentSchema,
  listAdjustmentsQuerySchema,
} from './adjustment.validation.js';

const router = Router();

router.use(authenticate, authorize(ROLES.ADMIN));

router.get('/', validate({ query: listAdjustmentsQuerySchema }), controller.list);
router.post('/', validate({ body: createAdjustmentSchema }), controller.create);
router.patch(
  '/:id/cancel',
  validate({ params: adjustmentIdParams }),
  controller.cancel
);

export default router;

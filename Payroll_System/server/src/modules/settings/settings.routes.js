import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { ROLES } from '../../shared/constants/roles.js';
import * as controller from './settings.controller.js';
import {
  calendarQuerySchema,
  settingKeyParams,
  settingsQuerySchema,
  updateSettingSchema,
} from './settings.validation.js';

const router = Router();

router.use(authenticate, authorize(ROLES.ADMIN));

router.get('/', validate({ query: settingsQuerySchema }), controller.list);
router.get(
  '/:key',
  validate({ params: settingKeyParams, query: settingsQuerySchema }),
  controller.getOne
);
router.patch(
  '/:key',
  validate({ params: settingKeyParams, body: updateSettingSchema }),
  controller.update
);

export const calendarRouter = Router();
calendarRouter.use(authenticate);
calendarRouter.get(
  '/holidays',
  validate({ query: calendarQuerySchema }),
  controller.holidays
);

export default router;

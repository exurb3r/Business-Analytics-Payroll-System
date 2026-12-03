import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { ROLES } from '../../shared/constants/roles.js';
import * as controller from './dashboard.controller.js';
import { adminDashboardQuerySchema } from './dashboard.validation.js';

const router = Router();

router.use(authenticate);
router.get('/admin', authorize(ROLES.ADMIN), validate({ query: adminDashboardQuerySchema }), controller.admin);
router.get('/me', controller.me);

export default router;

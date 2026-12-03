import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { ROLES } from '../../shared/constants/roles.js';
import * as controller from './audit.controller.js';
import { listAuditQuerySchema } from './audit.validation.js';

const router = Router();

router.use(authenticate, authorize(ROLES.ADMIN));
router.get('/', validate({ query: listAuditQuerySchema }), controller.list);

export default router;

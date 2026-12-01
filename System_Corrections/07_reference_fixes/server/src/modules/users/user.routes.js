import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { validate } from '../../middleware/validate.js';
import { changePasswordSchema } from '../auth/auth.validation.js';
import {
  changePasswordController,
  meController,
} from '../auth/auth.controller.js';

const router = Router();

router.get('/me', authenticate, meController);
router.patch('/me/password', authenticate, validate(changePasswordSchema), changePasswordController);

// Admin user CRUD/role/status routes belong here. See 03_backend_rebuild_guide.md
// §B3.3 for the required controllers, last-admin guard, and tests.

export default router;

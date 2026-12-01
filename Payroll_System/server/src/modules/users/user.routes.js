import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { ROLES } from '../../shared/constants/roles.js';
import * as controller from './user.controller.js';
import {
  changePasswordSchema,
  createUserSchema,
  listUsersQuery,
  updateMeSchema,
  updateRoleSchema,
  updateStatusSchema,
  userIdParams,
} from './user.validation.js';

const router = Router();

router.use(authenticate);

router.get('/me', controller.me);
router.patch('/me', validate({ body: updateMeSchema }), controller.updateMe);
router.patch(
  '/me/password',
  validate({ body: changePasswordSchema }),
  controller.changePassword
);

router.use(authorize(ROLES.ADMIN));

router.get('/', validate({ query: listUsersQuery }), controller.list);
router.post('/', validate({ body: createUserSchema }), controller.create);
router.patch(
  '/:id/role',
  validate({ params: userIdParams, body: updateRoleSchema }),
  controller.updateRole
);
router.patch(
  '/:id/status',
  validate({ params: userIdParams, body: updateStatusSchema }),
  controller.updateStatus
);

export default router;

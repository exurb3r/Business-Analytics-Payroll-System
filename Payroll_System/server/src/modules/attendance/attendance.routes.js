import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { validate } from '../../middleware/validate.js';
import { ROLES } from '../../shared/constants/roles.js';
import * as controller from './attendance.controller.js';
import {
  adminAttendanceCreateSchema,
  adminAttendanceQuerySchema,
  adminAttendanceUpdateSchema,
  approveAttendanceSchema,
  attendanceIdParams,
  rejectAttendanceSchema,
  selfAttendanceCreateSchema,
  selfAttendanceQuerySchema,
  selfAttendanceUpdateSchema,
} from './attendance.validation.js';

const router = Router();

router.use(authenticate);

// Self routes must be registered before the admin :id routes.
router.get(
  '/me',
  validate({ query: selfAttendanceQuerySchema }),
  controller.listMine
);
router.post(
  '/me',
  validate({ body: selfAttendanceCreateSchema }),
  controller.submitMine
);
router.patch(
  '/me/:id',
  validate({
    params: attendanceIdParams,
    body: selfAttendanceUpdateSchema,
  }),
  controller.updateMine
);

router.use(authorize(ROLES.ADMIN));

router.get(
  '/',
  validate({ query: adminAttendanceQuerySchema }),
  controller.list
);
router.post(
  '/',
  validate({ body: adminAttendanceCreateSchema }),
  controller.create
);
router.patch(
  '/:id/approve',
  validate({
    params: attendanceIdParams,
    body: approveAttendanceSchema,
  }),
  controller.approve
);
router.patch(
  '/:id/reject',
  validate({
    params: attendanceIdParams,
    body: rejectAttendanceSchema,
  }),
  controller.reject
);
router.patch(
  '/:id',
  validate({
    params: attendanceIdParams,
    body: adminAttendanceUpdateSchema,
  }),
  controller.override
);

export default router;

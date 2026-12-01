import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { authenticate } from '../../middleware/authenticate.js';
import { validate } from '../../middleware/validate.js';
import { loginSchema } from './auth.validation.js';
import {
  loginController,
  logoutController,
  refreshController,
} from './auth.controller.js';

const router = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
});

const refreshLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
});

router.post('/login', loginLimiter, validate(loginSchema), loginController);
router.post('/refresh', refreshLimiter, refreshController);
router.post('/logout', authenticate, logoutController);

export default router;

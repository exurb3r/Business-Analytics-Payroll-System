import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { authenticate } from '../../middleware/authenticate.js';
import { validate } from '../../middleware/validate.js';
import * as controller from './auth.controller.js';
import { loginSchema } from './auth.validation.js';

const router = Router();

function limitHandler(message) {
  return function rateLimitExceeded(req, res) {
    res.status(429).json({
      success: false,
      error: { code: 'RATE_LIMITED', message },
    });
  };
}

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  handler: limitHandler('Too many sign-in attempts. Try again in 15 minutes.'),
});

const refreshLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: true,
  legacyHeaders: false,
  handler: limitHandler('Too many session refreshes. Try again in 15 minutes.'),
});

router.post('/login', loginLimiter, validate({ body: loginSchema }), controller.login);
router.post('/refresh', refreshLimiter, controller.refresh);
router.post('/logout', authenticate, controller.logout);

export default router;

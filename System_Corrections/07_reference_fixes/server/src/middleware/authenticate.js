import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../modules/users/user.model.js';
import { unauthorized } from '../shared/errors/AppError.js';

export const ACCESS_COOKIE_NAME = 'ba_access';

export async function authenticate(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const match = /^Bearer\s+(.+)$/i.exec(header);
    const token = match?.[1] || req.cookies?.[ACCESS_COOKIE_NAME];

    if (!token) throw unauthorized('UNAUTHENTICATED');

    let payload;
    try {
      payload = jwt.verify(token, env.accessTokenSecret);
    } catch (err) {
      throw unauthorized(
        err.name === 'TokenExpiredError' ? 'TOKEN_EXPIRED' : 'INVALID_TOKEN',
        'Session is invalid or expired'
      );
    }

    const user = await User.findById(payload.sub)
      .select('_id email role employeeId isActive tokenVersion mustChangePassword');

    if (!user || !user.isActive) {
      throw unauthorized('UNAUTHENTICATED', 'Account is inactive or missing');
    }

    if (Number(payload.tokenVersion || 0) !== Number(user.tokenVersion || 0)) {
      throw unauthorized('TOKEN_REVOKED', 'Session has been revoked');
    }

    req.user = {
      id: user._id.toString(),
      email: user.email,
      role: user.role,
      employeeId: user.employeeId ? user.employeeId.toString() : null,
      mustChangePassword: Boolean(user.mustChangePassword),
    };

    next();
  } catch (err) {
    next(err);
  }
}

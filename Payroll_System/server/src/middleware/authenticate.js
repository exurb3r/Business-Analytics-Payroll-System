import { User } from '../modules/users/user.model.js';
import { Employee } from '../modules/employees/employee.model.js';
import { verifyAccess } from '../modules/auth/auth.tokens.js';
import { ACCESS_COOKIE_NAME } from '../modules/auth/auth.cookies.js';
import { unauthorized } from '../shared/errors/AppError.js';

function bearerToken(req) {
  const header = req.headers.authorization || '';
  const match = /^Bearer\s+(.+)$/i.exec(header);
  return match?.[1] || req.cookies?.[ACCESS_COOKIE_NAME] || null;
}

export async function authenticate(req, res, next) {
  try {
    const token = bearerToken(req);
    if (!token) throw unauthorized('UNAUTHENTICATED', 'Authentication required');

    const payload = verifyAccess(token);

    const user = await User.findById(payload.sub).select(
      '_id email role isActive tokenVersion'
    );

    if (!user || !user.isActive) {
      throw unauthorized('UNAUTHENTICATED', 'Account is inactive or missing');
    }

    if (Number(payload.tokenVersion ?? 0) !== Number(user.tokenVersion ?? 0)) {
      throw unauthorized('TOKEN_REVOKED', 'Session has been revoked');
    }

    const employee = await Employee.findOne({ userId: user._id }).select('_id').lean();

    req.user = {
      id: user._id.toString(),
      email: user.email,
      role: user.role,
      employeeId: employee?._id ? employee._id.toString() : null,
    };

    next();
  } catch (error) {
    next(error);
  }
}

export function requestActor(req) {
  return {
    actorId: req.user.id,
    role: req.user.role,
    ip: req.ip || '',
    requestId: req.id || '',
  };
}


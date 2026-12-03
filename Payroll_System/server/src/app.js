import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { env } from './config/env.js';
import { requestId } from './middleware/requestId.js';
import { requestLogger } from './middleware/requestLogger.js';
import { originCheck } from './middleware/originCheck.js';
import { notFound } from './middleware/notFound.js';
import { errorHandler } from './middleware/error.js';
import { sendData } from './shared/http/respond.js';
import authRoutes from './modules/auth/auth.routes.js';
import userRoutes from './modules/users/user.routes.js';
import employeeRoutes from './modules/employees/employee.routes.js';
import attendanceRoutes from './modules/attendance/attendance.routes.js';
import settingsRoutes, {
  calendarRouter,
} from './modules/settings/settings.routes.js';
import payPeriodRoutes from './modules/payroll/payPeriod.routes.js';
import payrollRoutes from './modules/payroll/payroll.routes.js';
import payslipRoutes from './modules/payslips/payslip.routes.js';
import auditRoutes from './modules/audit/audit.routes.js';
import dashboardRoutes from './modules/dashboard/dashboard.routes.js';

const app = express();

app.disable('x-powered-by');
app.use(helmet());
app.use(
  cors({
    origin: env.corsOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
  })
);
app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());
app.use(requestId);
app.use(requestLogger);
app.use(originCheck);

app.get('/api/health', (req, res) => sendData(res, { ok: true }));

app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/employees', employeeRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/calendar', calendarRouter);
app.use('/api/pay-periods', payPeriodRoutes);
app.use('/api/payroll', payrollRoutes);
app.use('/api/payslips', payslipRoutes);
app.use('/api/audit', auditRoutes);
app.use('/api/dashboard', dashboardRoutes);

app.use(notFound);
app.use(errorHandler);

export default app;

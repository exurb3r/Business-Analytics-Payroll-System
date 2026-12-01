import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { env } from './config/env.js';
import authRoutes from './modules/auth/auth.routes.js';
import userRoutes from './modules/users/user.routes.js';
import { errorHandler } from './middleware/error.js';
import { notFound } from './middleware/notFound.js';

const app = express();

app.use(helmet());
app.use(cors({ origin: env.corsOrigins, credentials: true }));
app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());

app.get('/api/health', (req, res) => {
  res.json({ success: true, data: { ok: true } });
});

app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);

// The remaining modules follow the same pattern. Build them in this order:
// app.use('/api/employees', employeeRoutes);
// app.use('/api/attendance', attendanceRoutes);
// app.use('/api/payroll', payrollRoutes);
// app.use('/api/payslips', payslipRoutes);
// app.use('/api/settings', settingsRoutes);
// app.use('/api/audit-logs', auditRoutes);
// app.use('/api/dashboard', dashboardRoutes);
// app.use('/api/pay-periods', payPeriodRoutes);

app.use(notFound);
app.use(errorHandler);

export default app;

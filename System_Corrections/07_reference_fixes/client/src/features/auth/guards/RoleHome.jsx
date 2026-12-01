import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../AuthContext.jsx';
import { ROLES } from '../../../config/roles.js';
import { api } from '../../../lib/apiClient.js';
import { CurrencyText } from '../../../components/common/CurrencyText.jsx';

function EmployeeHome() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    api.get('/dashboard/me')
      .then((result) => { if (alive) setData(result); })
      .catch((err) => { if (alive) setError(err.message); });
    return () => { alive = false; };
  }, []);

  if (error) return <p role="alert">{error}</p>;
  if (!data) return <p role="status">Loading dashboard…</p>;

  return (
    <section className="page">
      <header className="page-header">
        <h1>My dashboard</h1>
        <p>Your latest payslip and attendance summary.</p>
      </header>

      <div className="card">
        <h2>Latest payslip</h2>
        {data.latestPayslip ? (
          <p>
            {data.latestPayslip.periodLabel}: <CurrencyText minor={data.latestPayslip.netMinor} />
          </p>
        ) : (
          <p>No payslip has been released yet.</p>
        )}
      </div>

      <div className="card">
        <h2>Attendance</h2>
        <p>Pending: {data.attendance?.pending ?? 0}</p>
        <p>Approved this month: {data.attendance?.approved ?? 0}</p>
      </div>
    </section>
  );
}

export function RoleHome() {
  const { user } = useAuth();
  if (user?.role === ROLES.ADMIN) {
    return <Navigate to="/admin/dashboard" replace />;
  }
  return <EmployeeHome />;
}

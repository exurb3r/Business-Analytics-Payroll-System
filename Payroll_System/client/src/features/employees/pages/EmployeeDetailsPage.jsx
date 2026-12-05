import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { CurrencyText } from '../../../components/common/CurrencyText/CurrencyText.jsx';
import { EmptyState } from '../../../components/common/EmptyState/EmptyState.jsx';
import { PageHeader } from '../../../components/common/PageHeader/PageHeader.jsx';
import { QueryState } from '../../../components/common/QueryState/QueryState.jsx';
import { StatusBadge } from '../../../components/common/StatusBadge/StatusBadge.jsx';
import { Button } from '../../../components/ui/Button/Button.jsx';
import { useToast } from '../../../components/ui/Toast/Toast.jsx';
import { ROUTES } from '../../../config/routes.js';
import { useResource } from '../../../hooks/useResource.js';
import { formatDate } from '../../../utils/formatDate.js';
import { employeeApi } from '../api/employee.api.js';
import { BankDetailsCard } from '../components/BankDetailsCard.jsx';
import { EmployeeForm } from '../components/EmployeeForm.jsx';
import { StatusChangeDialog } from '../components/StatusChangeDialog.jsx';

const DAY_LABELS = {
  mon: 'Mon',
  tue: 'Tue',
  wed: 'Wed',
  thu: 'Thu',
  fri: 'Fri',
  sat: 'Sat',
  sun: 'Sun',
};

const TAX_LABELS = {
  single: 'Single',
  married: 'Married',
  head_of_household: 'Head of household',
};

function fullName(employee) {
  return [employee.firstName, employee.middleName, employee.lastName]
    .filter(Boolean)
    .join(' ');
}

function Detail({ label, children }) {
  return (
    <div className="detail-item">
      <span className="detail-label">{label}</span>
      <span className="detail-value">{children || '—'}</span>
    </div>
  );
}

export function EmployeeDetailsPage({ edit = false }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const [statusTarget, setStatusTarget] = useState(null);

  const { data: employee, loading, error, reload } = useResource(
    () => employeeApi.get(id),
    [id, edit]
  );

  async function save(payload) {
    setSaving(true);
    try {
      await employeeApi.update(id, payload);
      toast.success('Employee updated.');
      navigate(ROUTES.admin.employeeDetails(id));
    } finally {
      setSaving(false);
    }
  }

  if (error?.status === 404) {
    return (
      <div className="stack">
        <PageHeader title={edit ? 'Edit employee' : 'Employee'} />
        <EmptyState
          title="Employee not found"
          description="The employee record does not exist, or the link is out of date."
          action={
            <Link className="btn btn--secondary" to={ROUTES.admin.employees}>
              Back to employees
            </Link>
          }
        />
      </div>
    );
  }

  if (edit) {
    return (
      <div className="stack">
        <PageHeader
          title="Edit employee"
          description="Salary changes apply immediately, are audited, and never rewrite approved payslips."
          action={
            <Link
              className="btn btn--ghost"
              to={ROUTES.admin.employeeDetails(id)}
            >
              Back to record
            </Link>
          }
        />
        <QueryState loading={loading} error={error} onRetry={reload}>
          {employee ? (
            <div className="card">
              <EmployeeForm
                mode="edit"
                employee={employee}
                saving={saving}
                onSubmit={save}
                onCancel={() => navigate(ROUTES.admin.employeeDetails(id))}
              />
            </div>
          ) : null}
        </QueryState>
      </div>
    );
  }

  return (
    <div className="stack">
      <Link to={ROUTES.admin.employees}>← All employees</Link>

      <QueryState loading={loading} error={error} onRetry={reload}>
        {employee ? (
          <>
            <PageHeader
              title={fullName(employee)}
              description={`${employee.employeeNo} · ${employee.department} · ${employee.position}`}
              action={
                <Link
                  className="btn btn--primary"
                  to={ROUTES.admin.employeeEdit(id)}
                >
                  Edit employee
                </Link>
              }
            />

            <div className="inline-actions">
              <StatusBadge status={employee.status} />
              {employee.status === 'active' ? (
                <>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setStatusTarget('inactive')}
                  >
                    Deactivate
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => setStatusTarget('terminated')}
                  >
                    Mark terminated
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setStatusTarget('active')}
                  >
                    Reactivate record
                  </Button>
                  {employee.status !== 'terminated' ? (
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => setStatusTarget('terminated')}
                    >
                      Mark terminated
                    </Button>
                  ) : null}
                </>
              )}
            </div>

            <section className="card detail-section">
              <h2>Personal</h2>
              <div className="detail-grid">
                <Detail label="Employee number">{employee.employeeNo}</Detail>
                <Detail label="Email">{employee.email}</Detail>
                <Detail label="Phone">{employee.contact?.phone}</Detail>
                <Detail label="Address">{employee.contact?.address}</Detail>
              </div>
            </section>

            <section className="card detail-section">
              <h2>Employment</h2>
              <div className="detail-grid">
                <Detail label="Department">{employee.department}</Detail>
                <Detail label="Position">{employee.position}</Detail>
                <Detail label="Employment type">{employee.employmentType}</Detail>
                <Detail label="Date hired">{formatDate(employee.dateHired)}</Detail>
                <Detail label="Status">
                  <StatusBadge status={employee.status} />
                </Detail>
              </div>
            </section>

            <section className="card detail-section">
              <h2>Pay</h2>
              <div className="detail-grid">
                <Detail label="Pay type">{employee.payType}</Detail>
                <Detail label="Base rate">
                  <CurrencyText minor={employee.baseRateMinor} />
                </Detail>
                <Detail label="Tax status">
                  {TAX_LABELS[employee.taxStatus] ?? employee.taxStatus}
                </Detail>
              </div>
              <p className="field__hint">
                Salary changes go through the edit form and are audited. Approved payslips keep
                their original values.
              </p>
            </section>

            <section className="card detail-section">
              <h2>Schedule</h2>
              <div className="detail-grid">
                <Detail label="Working days">
                  {(employee.schedule?.workDays ?? [])
                    .map((day) => DAY_LABELS[day] ?? day)
                    .join(', ')}
                </Detail>
                <Detail label="Shift">
                  {employee.schedule?.startTime} – {employee.schedule?.endTime}
                </Detail>
                <Detail label="Hours per day">{employee.schedule?.hoursPerDay}</Detail>
                <Detail label="Break">{employee.schedule?.breakMinutes} minutes</Detail>
                <Detail label="Night shift">
                  {employee.schedule?.nightShift ? 'Yes' : 'No'}
                </Detail>
              </div>
            </section>

            <BankDetailsCard employeeId={employee.id} />

            <StatusChangeDialog
              employee={employee}
              target={statusTarget}
              onClose={() => setStatusTarget(null)}
              onChanged={reload}
            />
          </>
        ) : null}
      </QueryState>
    </div>
  );
}

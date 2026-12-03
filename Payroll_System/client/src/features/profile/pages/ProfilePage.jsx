import { CurrencyText } from '../../../components/common/CurrencyText/CurrencyText.jsx';
import { EmptyState } from '../../../components/common/EmptyState/EmptyState.jsx';
import { PageHeader } from '../../../components/common/PageHeader/PageHeader.jsx';
import { QueryState } from '../../../components/common/QueryState/QueryState.jsx';
import { StatusBadge } from '../../../components/common/StatusBadge/StatusBadge.jsx';
import { useToast } from '../../../components/ui/Toast/Toast.jsx';
import { useAuth } from '../../auth/hooks/useAuth.js';
import { useResource } from '../../../hooks/useResource.js';
import { formatDate } from '../../../utils/formatDate.js';
import { profileApi } from '../api/profile.api.js';
import { ContactForm } from '../components/ContactForm.jsx';

const TAX_LABELS = {
  single: 'Single',
  married: 'Married',
  head_of_household: 'Head of household',
};

export function ProfilePage() {
  const { user } = useAuth();
  const toast = useToast();
  const { data: employee, loading, error, reload } = useResource(
    () => profileApi.me(),
    []
  );

  async function saveContact(contact) {
    await profileApi.updateContact(contact);
    toast.success('Contact details saved.');
    await reload();
  }

  if (error?.status === 404) {
    return (
      <div className="stack">
        <PageHeader title="My profile" />
        <EmptyState
          title="No employee profile linked"
          description="Your account is not linked to an employee record yet. Ask payroll to link it before editing contact details."
        />
      </div>
    );
  }

  return (
    <div className="stack">
      <PageHeader
        title="My profile"
        description="Employment and pay details are read-only. Keep your contact information current."
      />

      <QueryState loading={loading} error={error} onRetry={reload}>
        {employee ? (
          <>
            <section className="card detail-section">
              <h2>Personal</h2>
              <div className="detail-grid">
                <div className="detail-item">
                  <span className="detail-label">Name</span>
                  <span className="detail-value">
                    {[employee.firstName, employee.middleName, employee.lastName]
                      .filter(Boolean)
                      .join(' ')}
                  </span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Employee number</span>
                  <span className="detail-value">{employee.employeeNo}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Account email</span>
                  <span className="detail-value">{employee.email ?? user?.email ?? '—'}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Status</span>
                  <span className="detail-value">
                    <StatusBadge status={employee.status} />
                  </span>
                </div>
              </div>
            </section>

            <section className="card detail-section">
              <h2>Employment</h2>
              <div className="detail-grid">
                <div className="detail-item">
                  <span className="detail-label">Department</span>
                  <span className="detail-value">{employee.department}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Position</span>
                  <span className="detail-value">{employee.position}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Employment type</span>
                  <span className="detail-value">{employee.employmentType}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Date hired</span>
                  <span className="detail-value">{formatDate(employee.dateHired)}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Pay type</span>
                  <span className="detail-value">{employee.payType}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Base rate</span>
                  <span className="detail-value">
                    <CurrencyText minor={employee.baseRateMinor} />
                  </span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Tax status</span>
                  <span className="detail-value">
                    {TAX_LABELS[employee.taxStatus] ?? employee.taxStatus ?? '—'}
                  </span>
                </div>
              </div>
              <p className="field__hint">
                Salary, bank, schedule, and status changes are handled by payroll/HR and are
                audited.
              </p>
            </section>

            <section className="card detail-section">
              <h2>Contact</h2>
              <ContactForm employee={employee} onSubmit={saveContact} />
            </section>
          </>
        ) : null}
      </QueryState>
    </div>
  );
}

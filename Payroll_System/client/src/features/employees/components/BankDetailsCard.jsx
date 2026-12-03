import { useState } from 'react';
import { ConfirmDialog } from '../../../components/common/ConfirmDialog/ConfirmDialog.jsx';
import { Button } from '../../../components/ui/Button/Button.jsx';
import { errorMessage } from '../../../utils/formErrors.js';
import { employeeApi } from '../api/employee.api.js';

export function BankDetailsCard({ employeeId }) {
  const [confirming, setConfirming] = useState(false);
  const [bank, setBank] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function reveal() {
    setLoading(true);
    setError('');
    try {
      const data = await employeeApi.revealBank(employeeId);
      setBank(data);
      setConfirming(false);
    } catch (requestError) {
      setError(errorMessage(requestError));
      setConfirming(false);
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="card detail-section">
      <div className="inline-actions">
        <h2>Bank details</h2>
        {bank ? (
          <Button size="sm" variant="ghost" onClick={() => setBank(null)}>
            Hide
          </Button>
        ) : (
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              setError('');
              setConfirming(true);
            }}
          >
            Reveal
          </Button>
        )}
      </div>

      {error ? (
        <p className="callout callout--warning" role="alert">
          {error}
        </p>
      ) : null}

      {bank ? (
        <div className="detail-grid">
          <div className="detail-item">
            <span className="detail-label">Bank</span>
            <span className="detail-value">{bank.bankName || '—'}</span>
          </div>
          <div className="detail-item">
            <span className="detail-label">Account name</span>
            <span className="detail-value">{bank.accountName || '—'}</span>
          </div>
          <div className="detail-item">
            <span className="detail-label">Account number</span>
            <span className="detail-value">{bank.accountNumber || '—'}</span>
          </div>
        </div>
      ) : (
        <p className="field__hint">
          Hidden for privacy. Revealing the account number writes an audit entry and is never
          cached after you leave this page.
        </p>
      )}

      <ConfirmDialog
        open={confirming}
        title="Reveal bank details?"
        description="The account number is decrypted for this request only."
        confirmLabel="Reveal account number"
        loading={loading}
        summary={
          <p>
            This action is recorded in the audit log with masked values. Do not share the number
            outside authorised payroll work.
          </p>
        }
        onConfirm={reveal}
        onClose={() => {
          if (!loading) setConfirming(false);
        }}
      />
    </section>
  );
}

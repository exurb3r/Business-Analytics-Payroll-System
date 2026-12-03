import { ConfirmDialog } from '../../../components/common/ConfirmDialog/ConfirmDialog.jsx';
import { CurrencyText } from '../../../components/common/CurrencyText/CurrencyText.jsx';

export function ApproveRunDialog({ open, mode, run, loading, error, onConfirm, onClose }) {
  const approving = mode === 'approve';
  return (
    <ConfirmDialog
      open={open}
      title={approving ? 'Approve payroll run?' : 'Mark payroll run as paid?'}
      description={run?.period?.label}
      confirmLabel={approving ? 'Approve run' : 'Mark paid'}
      variant={approving ? 'primary' : 'secondary'}
      loading={loading}
      summary={
        <div className="stack">
          <dl className="detail-grid">
            <div className="detail-item">
              <dt className="detail-label">Employees</dt>
              <dd className="detail-value">{run?.totals?.employeeCount ?? 0}</dd>
            </div>
            <div className="detail-item">
              <dt className="detail-label">Gross</dt>
              <dd className="detail-value">
                <CurrencyText minor={run?.totals?.grossMinor ?? 0} />
              </dd>
            </div>
            <div className="detail-item">
              <dt className="detail-label">Deductions</dt>
              <dd className="detail-value">
                <CurrencyText minor={run?.totals?.deductionsMinor ?? 0} />
              </dd>
            </div>
            <div className="detail-item">
              <dt className="detail-label">Net</dt>
              <dd className="detail-value">
                <CurrencyText minor={run?.totals?.netMinor ?? 0} />
              </dd>
            </div>
          </dl>
          <p>
            {approving
              ? 'Approving freezes the payslips and locks attendance, settings, and adjustments for this period.'
              : 'Marking paid is final. It cannot be undone and corrections belong to a later period.'}
          </p>
          {error ? (
            <p className="form-error" role="alert">
              {error}
            </p>
          ) : null}
        </div>
      }
      onConfirm={onConfirm}
      onClose={() => {
        if (!loading) onClose();
      }}
    />
  );
}

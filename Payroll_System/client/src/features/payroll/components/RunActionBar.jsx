import { Button } from '../../../components/ui/Button/Button.jsx';

export function RunActionBar({ status, busy, onCalculate, onApprove, onPay }) {
  if (status === 'paid') {
    return (
      <p className="callout">
        This run is paid and immutable. Corrections belong to a later period.
      </p>
    );
  }

  return (
    <div className="inline-actions">
      {status === 'draft' ? (
        <Button loading={busy} onClick={onCalculate}>
          Calculate payroll
        </Button>
      ) : null}
      {status === 'calculated' ? (
        <Button loading={busy} onClick={onApprove}>
          Approve run
        </Button>
      ) : null}
      {status === 'approved' ? (
        <Button loading={busy} onClick={onPay}>
          Mark paid
        </Button>
      ) : null}
    </div>
  );
}

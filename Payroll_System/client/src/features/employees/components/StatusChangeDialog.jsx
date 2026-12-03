import { useEffect, useState } from 'react';
import { ConfirmDialog } from '../../../components/common/ConfirmDialog/ConfirmDialog.jsx';
import { useToast } from '../../../components/ui/Toast/Toast.jsx';
import { errorMessage } from '../../../utils/formErrors.js';
import { employeeApi } from '../api/employee.api.js';

const LABELS = {
  active: 'Reactivate',
  inactive: 'Deactivate',
  terminated: 'Terminate',
};

export function StatusChangeDialog({ employee, target, onClose, onChanged }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const toast = useToast();

  useEffect(() => {
    setError('');
  }, [target]);

  async function change() {
    if (!target) return;
    setLoading(true);
    setError('');
    try {
      await employeeApi.update(employee.id, { status: target });
      toast.success(`Employee marked ${target}.`);
      onChanged();
      onClose();
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }

  const disablesLogin = target === 'inactive' || target === 'terminated';

  return (
    <ConfirmDialog
      open={Boolean(target)}
      title={`${LABELS[target] ?? 'Change'} employee?`}
      description={
        employee ? `${employee.firstName} ${employee.lastName} (${employee.email ?? 'no email'})` : ''
      }
      confirmLabel={LABELS[target] ?? 'Confirm'}
      variant={disablesLogin ? 'danger' : 'primary'}
      loading={loading}
      summary={
        <div className="stack">
          <p>
            {disablesLogin
              ? 'The linked login is disabled immediately and cannot sign in. Existing payslips and attendance are kept.'
              : 'The employee record returns to active. The linked login stays disabled; reactivate the account separately under Users.'}
          </p>
          {error ? (
            <p className="form-error" role="alert">
              {error}
            </p>
          ) : null}
        </div>
      }
      onConfirm={change}
      onClose={() => {
        if (!loading) onClose();
      }}
    />
  );
}

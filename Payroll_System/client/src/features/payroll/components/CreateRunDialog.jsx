import { useEffect, useState } from 'react';
import { Button } from '../../../components/ui/Button/Button.jsx';
import { Modal } from '../../../components/ui/Modal/Modal.jsx';
import { Select } from '../../../components/ui/Select/Select.jsx';
import { fieldErrors, firstError } from '../../../utils/formErrors.js';
import { formatDate } from '../../../utils/formatDate.js';
import { payrollApi } from '../api/payroll.api.js';

export function CreateRunDialog({ open, periods, onClose, onCreated }) {
  const [periodId, setPeriodId] = useState('');
  const [error, setError] = useState('');
  const [fieldError, setFieldError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setPeriodId(periods[0]?.id ?? '');
    setError('');
    setFieldError('');
    // Reset only when the dialog opens; the parent recomputes `periods` each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  function close() {
    if (saving) return;
    onClose();
  }

  async function submit(event) {
    event.preventDefault();
    if (!periodId) {
      setFieldError('Choose a pay period');
      return;
    }
    setSaving(true);
    setError('');
    setFieldError('');
    try {
      const run = await payrollApi.createRun(periodId);
      onCreated(run);
      onClose();
    } catch (requestError) {
      setError(firstError(requestError));
      setFieldError(fieldErrors(requestError).periodId ?? '');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      title="Create payroll run"
      description="The run starts as a draft. Calculating it locks the period inputs."
      onClose={close}
      footer={
        <>
          <Button variant="ghost" onClick={close} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="create-run-form" loading={saving}>
            Create run
          </Button>
        </>
      }
    >
      <form id="create-run-form" className="stack" onSubmit={submit}>
        {error ? (
          <div className="form-error" role="alert">
            {error}
          </div>
        ) : null}
        {periods.length === 0 ? (
          <p className="callout">
            Every open pay period already has a run. Create a new period first.
          </p>
        ) : (
          <Select
            label="Pay period"
            value={periodId}
            error={fieldError}
            onChange={(event) => setPeriodId(event.target.value)}
            required
          >
            {periods.map((period) => (
              <option key={period.id} value={period.id}>
                {period.label} · {formatDate(period.startDate)} – {formatDate(period.endDate)}
              </option>
            ))}
          </Select>
        )}
      </form>
    </Modal>
  );
}

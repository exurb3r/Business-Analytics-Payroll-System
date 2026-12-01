import { Button } from '../../ui/Button/Button.jsx';
import { Modal } from '../../ui/Modal/Modal.jsx';

export function ConfirmDialog({
  open,
  title,
  description,
  summary,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'primary',
  loading = false,
  onConfirm,
  onClose,
}) {
  return (
    <Modal
      open={open}
      title={title}
      description={description}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button variant={variant} loading={loading} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {summary ? <div className="confirm-summary">{summary}</div> : null}
    </Modal>
  );
}

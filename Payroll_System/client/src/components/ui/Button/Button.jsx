import { Spinner } from '../Spinner/Spinner.jsx';

const VARIANTS = new Set(['primary', 'secondary', 'ghost', 'danger']);

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  type = 'button',
  className = '',
  children,
  ...rest
}) {
  const safeVariant = VARIANTS.has(variant) ? variant : 'primary';
  const classes = [
    'btn',
    `btn--${safeVariant}`,
    size === 'sm' ? 'btn--sm' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button
      type={type}
      className={classes}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? (
        <>
          <Spinner size="sm" label="Loading" />
          <span>Working…</span>
        </>
      ) : (
        children
      )}
    </button>
  );
}

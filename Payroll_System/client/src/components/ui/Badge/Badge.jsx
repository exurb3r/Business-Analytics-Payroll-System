const TONES = new Set(['ink', 'teal', 'muted', 'danger', 'warning']);

export function Badge({ tone = 'muted', className = '', children }) {
  const safeTone = TONES.has(tone) ? tone : 'muted';
  return (
    <span className={`badge badge--${safeTone} ${className}`.trim()}>{children}</span>
  );
}

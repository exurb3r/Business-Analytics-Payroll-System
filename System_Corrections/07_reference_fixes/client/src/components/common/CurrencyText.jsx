import { formatCurrency } from '../../utils/formatCurrency.js';

export function CurrencyText({ minor, className = '' }) {
  return (
    <span className={`currency-text ${className}`.trim()}>
      {formatCurrency(minor)}
    </span>
  );
}

import { formatCurrency } from '../../../utils/formatCurrency.js';

export function CurrencyText({ minor, className = '' }) {
  return <span className={`currency ${className}`.trim()}>{formatCurrency(minor)}</span>;
}

import { CurrencyText } from '../../../components/common/CurrencyText/CurrencyText.jsx';

export function RunTotalsCard({ totals }) {
  const value = totals ?? {};
  return (
    <div className="stat-grid">
      <div className="stat-card">
        <span className="stat-label">Employees</span>
        <span className="stat-value">{value.employeeCount ?? 0}</span>
      </div>
      <div className="stat-card">
        <span className="stat-label">Gross</span>
        <span className="stat-value">
          <CurrencyText minor={value.grossMinor ?? 0} />
        </span>
      </div>
      <div className="stat-card">
        <span className="stat-label">Deductions</span>
        <span className="stat-value">
          <CurrencyText minor={value.deductionsMinor ?? 0} />
        </span>
      </div>
      <div className="stat-card">
        <span className="stat-label">Net</span>
        <span className="stat-value">
          <CurrencyText minor={value.netMinor ?? 0} />
        </span>
      </div>
    </div>
  );
}

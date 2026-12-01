import { CurrencyText } from '../../../components/common/CurrencyText.jsx';
import { formatDate } from '../../../utils/formatCurrency.js';

function LineTable({ title, lines, emptyLabel }) {
  return (
    <section>
      <h3>{title}</h3>
      {lines?.length ? (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Item</th>
                <th scope="col" className="money">Amount</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((line, index) => (
                <tr key={`${line.code}-${index}`}>
                  <td>{line.label}</td>
                  <td className="money"><CurrencyText minor={line.amountMinor} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p>{emptyLabel}</p>
      )}
    </section>
  );
}

export function PayslipBreakdown({ payslip }) {
  if (!payslip) return null;

  return (
    <article className="card payslip">
      <header className="page-header">
        <p className="eyebrow">Payslip</p>
        <h1>{payslip.period?.label || payslip.periodLabel || 'Pay period'}</h1>
        <p>
          {payslip.employee?.name || payslip.snapshot?.employeeName || 'Employee'}
          {payslip.period?.startDate ? ` · ${formatDate(payslip.period.startDate)} – ${formatDate(payslip.period.endDate)}` : ''}
        </p>
      </header>

      <LineTable title="Earnings" lines={payslip.earnings} emptyLabel="No earnings recorded." />
      <LineTable title="Deductions" lines={payslip.deductions} emptyLabel="No deductions recorded." />

      <footer className="payslip-totals">
        <p>
          <span>Gross pay</span>
          <CurrencyText minor={payslip.grossMinor} />
        </p>
        <p className="net-pay">
          <span>Net pay</span>
          <CurrencyText minor={payslip.netMinor} />
        </p>
      </footer>
    </article>
  );
}

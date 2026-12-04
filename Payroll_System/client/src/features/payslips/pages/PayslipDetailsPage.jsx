import { Link, useParams } from 'react-router-dom';
import { CurrencyText } from '../../../components/common/CurrencyText/CurrencyText.jsx';
import { EmptyState } from '../../../components/common/EmptyState/EmptyState.jsx';
import { PageHeader } from '../../../components/common/PageHeader/PageHeader.jsx';
import { QueryState } from '../../../components/common/QueryState/QueryState.jsx';
import { StatusBadge } from '../../../components/common/StatusBadge/StatusBadge.jsx';
import { Button } from '../../../components/ui/Button/Button.jsx';
import { Table } from '../../../components/ui/Table/Table.jsx';
import { ROUTES } from '../../../config/routes.js';
import { useResource } from '../../../hooks/useResource.js';
import { formatDate } from '../../../utils/formatDate.js';
import { payslipApi } from '../api/payslip.api.js';

function lineRows(lines, prefix) {
  return (lines ?? []).map((line, index) => ({
    ...line,
    id: `${prefix}-${index}`,
  }));
}

function LineTable({ caption, lines, emptyText, prefix }) {
  const columns = [
    {
      key: 'label',
      header: 'Description',
      render: (line) => (
        <div className="stack" style={{ gap: 2 }}>
          <span>{line.label}</span>
          <span className="field__hint">
            {line.code}
            {line.minutes !== undefined ? ` · ${line.minutes} min` : ''}
            {line.rateMinor !== undefined ? (
              <>
                {' · rate '}
                <CurrencyText minor={line.rateMinor} />
              </>
            ) : null}
          </span>
        </div>
      ),
    },
    {
      key: 'amountMinor',
      header: 'Amount',
      align: 'right',
      render: (line) => <CurrencyText minor={line.amountMinor} />,
    },
  ];

  const rows = lineRows(lines, prefix);
  if (rows.length === 0) {
    return <p className="empty-inline">{emptyText}</p>;
  }

  return <Table columns={columns} rows={rows} caption={caption} />;
}

export function PayslipDetailsPage() {
  const { id } = useParams();
  const { data: payslip, loading, error, reload } = useResource(
    () => payslipApi.get(id),
    [id]
  );

  if (error?.status === 404) {
    return (
      <div className="stack">
        <PageHeader title="Payslip" />
        <EmptyState
          title="Payslip not found"
          description="The payslip does not exist, or it belongs to another employee."
          action={
            <Link className="btn btn--secondary" to={ROUTES.dashboard}>
              Back to dashboard
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="stack payslip-print">
      <QueryState loading={loading} error={error} onRetry={reload}>
        {payslip ? (
          <>
            <PageHeader
              title="Payslip"
              description={`${payslip.employee?.name ?? 'Employee'} · ${payslip.period?.label ?? ''}`}
              action={
                <div className="inline-actions">
                  <a
                    className="btn btn--ghost"
                    href={payslipApi.pdfUrl(payslip.id)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Download PDF
                  </a>
                  <Button variant="secondary" onClick={() => window.print()}>
                    Print
                  </Button>
                </div>
              }
            />

            <section className="card detail-section">
              <div className="detail-grid">
                <div className="detail-item">
                  <span className="detail-label">Employee</span>
                  <span className="detail-value">
                    {payslip.employee?.name}
                    {payslip.employee?.employeeNo ? ` · ${payslip.employee.employeeNo}` : ''}
                  </span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Period</span>
                  <span className="detail-value">
                    {payslip.period?.startDate
                      ? `${formatDate(payslip.period.startDate)} – ${formatDate(payslip.period.endDate)}`
                      : '—'}
                  </span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Run status</span>
                  <span className="detail-value">
                    <StatusBadge status={payslip.runStatus} />
                  </span>
                </div>
              </div>
            </section>

            {payslip.warnings?.length ? (
              <section className="card detail-section" aria-label="Warnings">
                <h2>Warnings</h2>
                <ul className="callout callout--warning">
                  {payslip.warnings.map((warning, index) => (
                    <li key={`${warning.code}-${index}`}>
                      {warning.message}
                      {warning.shortfallMinor !== undefined ? (
                        <>
                          {' (shortfall '}
                          <CurrencyText minor={warning.shortfallMinor} />
                          {')'}
                        </>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            <section className="card detail-section">
              <h2>Earnings</h2>
              <LineTable
                caption="Earnings"
                lines={payslip.earnings}
                emptyText="No earnings on this payslip."
                prefix="earning"
              />
            </section>

            <section className="card detail-section">
              <h2>Deductions</h2>
              <LineTable
                caption="Deductions"
                lines={payslip.deductions}
                emptyText="No deductions on this payslip."
                prefix="deduction"
              />
            </section>

            <section className="card detail-section" aria-label="Totals">
              <div className="stat-grid">
                <div className="stat-card">
                  <span className="stat-label">Gross</span>
                  <span className="stat-value">
                    <CurrencyText minor={payslip.grossMinor} />
                  </span>
                </div>
                <div className="stat-card">
                  <span className="stat-label">Deductions</span>
                  <span className="stat-value">
                    <CurrencyText minor={payslip.deductionsMinor} />
                  </span>
                </div>
                <div className="stat-card payslip-net">
                  <span className="stat-label">Net</span>
                  <span className="stat-value">
                    <CurrencyText minor={payslip.netMinor} />
                  </span>
                </div>
              </div>
              <p className="field__hint">
                These amounts come from the immutable payroll snapshot. This page never
                calculates pay.
              </p>
            </section>
          </>
        ) : null}
      </QueryState>
    </div>
  );
}

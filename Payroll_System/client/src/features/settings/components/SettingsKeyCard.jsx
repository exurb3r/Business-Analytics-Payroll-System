import { JsonBlock } from '../../../components/common/JsonBlock/JsonBlock.jsx';
import { Badge } from '../../../components/ui/Badge/Badge.jsx';
import { Button } from '../../../components/ui/Button/Button.jsx';
import { Table } from '../../../components/ui/Table/Table.jsx';
import { formatDate } from '../../../utils/formatDate.js';
import { SETTING_LABELS, SAMPLE_KEYS } from '../keys.js';

export function SettingsKeyCard({ setting, onEdit }) {
  const label = SETTING_LABELS[setting.key] ?? setting.key;
  const isSample = SAMPLE_KEYS.includes(setting.key);

  const historyColumns = [
    {
      key: 'version',
      header: 'Version',
      render: (row) => <Badge tone="muted">v{row.version}</Badge>,
    },
    {
      key: 'effectiveFrom',
      header: 'Effective from',
      render: (row) => formatDate(row.effectiveFrom),
    },
    {
      key: 'effectiveTo',
      header: 'Effective to',
      render: (row) => (row.effectiveTo ? formatDate(row.effectiveTo) : 'Open'),
    },
    {
      key: 'value',
      header: 'Value',
      render: (row) => <JsonBlock label="View value" value={row.value} />,
    },
  ];

  return (
    <section className="card detail-section">
      <div className="inline-actions">
        <h2>{label}</h2>
        <Badge tone="ink">v{setting.version}</Badge>
        <span className="field__hint">
          Effective from {formatDate(setting.effectiveFrom)}
          {setting.effectiveTo ? ` to ${formatDate(setting.effectiveTo)}` : ''}
        </span>
        <Button size="sm" variant="secondary" onClick={() => onEdit(setting)}>
          Edit
        </Button>
      </div>

      {isSample ? (
        <p className="callout callout--warning">
          Sample data — replace with the employer&apos;s current table before production.
        </p>
      ) : null}

      <JsonBlock label="Current value" value={setting.value} />

      <details className="json-block">
        <summary>Version history ({setting.history?.length ?? 0})</summary>
        <div className="stack">
          <Table
            columns={historyColumns}
            rows={setting.history ?? []}
            caption={`${label} version history`}
          />
        </div>
      </details>
    </section>
  );
}

import { useState } from 'react';
import { ConfirmDialog } from '../../../components/common/ConfirmDialog/ConfirmDialog.jsx';
import { PageHeader } from '../../../components/common/PageHeader/PageHeader.jsx';
import { QueryState } from '../../../components/common/QueryState/QueryState.jsx';
import { Button } from '../../../components/ui/Button/Button.jsx';
import { DatePicker } from '../../../components/ui/DatePicker/DatePicker.jsx';
import { Textarea } from '../../../components/ui/Textarea/Textarea.jsx';
import { useToast } from '../../../components/ui/Toast/Toast.jsx';
import { useResource } from '../../../hooks/useResource.js';
import { firstError } from '../../../utils/formErrors.js';
import { todayKey } from '../../../utils/formatDate.js';
import { settingsApi } from '../api/settings.api.js';
import { HolidayTable } from '../components/HolidayTable.jsx';
import { SettingsKeyCard } from '../components/SettingsKeyCard.jsx';
import { SETTING_KEYS, SETTING_LABELS } from '../keys.js';

export function SettingsPage() {
  const toast = useToast();
  const [editing, setEditing] = useState(null);
  const [jsonText, setJsonText] = useState('');
  const [effectiveFrom, setEffectiveFrom] = useState(todayKey());
  const [editorError, setEditorError] = useState('');
  const [saving, setSaving] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const { data, loading, error, reload } = useResource(
    () => Promise.all(SETTING_KEYS.map((key) => settingsApi.get(key))),
    [refreshKey]
  );

  const settings = Array.isArray(data) ? data : [];
  const holidays = settings.find((setting) => setting.key === 'holidays')?.value ?? [];

  function refresh() {
    setRefreshKey((value) => value + 1);
  }

  function openEditor(setting) {
    setEditing(setting);
    setJsonText(JSON.stringify(setting.value, null, 2));
    setEffectiveFrom(todayKey());
    setEditorError('');
  }

  async function save() {
    if (!editing) return;

    let parsed;
    try {
      parsed = JSON.parse(jsonText);
    } catch (parseError) {
      setEditorError(`Invalid JSON: ${parseError.message}`);
      return;
    }

    setSaving(true);
    setEditorError('');
    try {
      await settingsApi.update(editing.key, {
        value: parsed,
        effectiveFrom,
      });
      toast.success('Settings saved.');
      setEditing(null);
      refresh();
    } catch (requestError) {
      setEditorError(firstError(requestError));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="stack">
      <PageHeader
        title="Settings"
        description="Effective-dated policy inputs. A change applies from its effective date and never rewrites approved payslips."
      />

      <p className="callout callout--warning">
        SSS, PhilHealth, HDMF, and withholding tax ship as sample tables. Replace them with the
        employer&apos;s current tables before production.
      </p>

      <QueryState loading={loading} error={error} onRetry={reload}>
        <section className="card detail-section">
          <div className="inline-actions">
            <h2>Holidays</h2>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                const holidaySetting = settings.find(
                  (setting) => setting.key === 'holidays'
                );
                if (holidaySetting) openEditor(holidaySetting);
              }}
            >
              Edit holidays
            </Button>
          </div>
          <p className="field__hint">
            Holidays resolve from the effective <code>holidays</code> setting, the same source
            payroll uses.
          </p>
          <HolidayTable holidays={holidays} />
        </section>

        {settings.map((setting) => (
          <SettingsKeyCard
            key={setting.key}
            setting={setting}
            onEdit={openEditor}
          />
        ))}
      </QueryState>

      <ConfirmDialog
        open={Boolean(editing)}
        title={`Edit ${editing ? SETTING_LABELS[editing.key] ?? editing.key : 'setting'}`}
        description="This changes future payroll behavior and is audited."
        confirmLabel="Save settings"
        loading={saving}
        summary={
          <div className="stack">
            <Textarea
              label="Value (JSON)"
              rows={14}
              spellCheck="false"
              value={jsonText}
              error={editorError}
              onChange={(event) => setJsonText(event.target.value)}
            />
            <DatePicker
              label="Effective from"
              hint="Today's resolved value stays unchanged until this date."
              value={effectiveFrom}
              onChange={(event) => setEffectiveFrom(event.target.value)}
              required
            />
            <p className="field__hint">
              The client checks JSON syntax only. The server validates the shape and may reject
              this change.
            </p>
          </div>
        }
        onConfirm={save}
        onClose={() => {
          if (!saving) {
            setEditing(null);
            setEditorError('');
          }
        }}
      />
    </div>
  );
}

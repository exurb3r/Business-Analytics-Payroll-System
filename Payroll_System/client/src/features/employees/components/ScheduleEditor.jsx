import { Checkbox } from '../../../components/ui/Checkbox/Checkbox.jsx';
import { Input } from '../../../components/ui/Input/Input.jsx';

export const WEEKDAYS = [
  { key: 'mon', label: 'Mon' },
  { key: 'tue', label: 'Tue' },
  { key: 'wed', label: 'Wed' },
  { key: 'thu', label: 'Thu' },
  { key: 'fri', label: 'Fri' },
  { key: 'sat', label: 'Sat' },
  { key: 'sun', label: 'Sun' },
];

export function ScheduleEditor({ value, onChange, errors = {} }) {
  function set(field, next) {
    onChange({ ...value, [field]: next });
  }

  function toggleDay(key) {
    const workDays = value.workDays.includes(key)
      ? value.workDays.filter((day) => day !== key)
      : [...value.workDays, key];
    set('workDays', workDays);
  }

  return (
    <fieldset className="form-section">
      <legend>Schedule</legend>
      <div className="weekday-grid">
        {WEEKDAYS.map((day) => (
          <Checkbox
            key={day.key}
            label={day.label}
            checked={value.workDays.includes(day.key)}
            onChange={() => toggleDay(day.key)}
          />
        ))}
      </div>
      {errors['schedule.workDays'] || errors.workDays ? (
        <span className="field__error" role="alert">
          {errors['schedule.workDays'] || errors.workDays}
        </span>
      ) : null}
      <div className="form-grid">
        <Input
          label="Start time"
          type="time"
          value={value.startTime}
          error={errors['schedule.startTime']}
          onChange={(event) => set('startTime', event.target.value)}
          required
        />
        <Input
          label="End time"
          type="time"
          value={value.endTime}
          error={errors['schedule.endTime']}
          onChange={(event) => set('endTime', event.target.value)}
          required
        />
        <Input
          label="Hours per day"
          type="number"
          min="1"
          max="24"
          value={value.hoursPerDay}
          error={errors['schedule.hoursPerDay']}
          onChange={(event) => set('hoursPerDay', Number(event.target.value))}
          required
        />
        <Input
          label="Break minutes"
          type="number"
          min="0"
          max="1440"
          value={value.breakMinutes}
          error={errors['schedule.breakMinutes']}
          onChange={(event) => set('breakMinutes', Number(event.target.value))}
          required
        />
      </div>
      <Checkbox
        label="Night shift"
        checked={Boolean(value.nightShift)}
        onChange={(event) => set('nightShift', event.target.checked)}
      />
    </fieldset>
  );
}

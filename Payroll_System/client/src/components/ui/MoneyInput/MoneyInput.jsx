import { useEffect, useId, useState } from 'react';

export function parseMoneyInput(text) {
  const cleaned = String(text ?? '')
    .replace(/[₱,\s]/g, '')
    .trim();
  if (!/^\d{1,10}(\.\d{0,2})?$/.test(cleaned)) return null;
  const [pesos, rawCents = ''] = cleaned.split('.');
  const cents = rawCents.padEnd(2, '0');
  const minor = Number(pesos) * 100 + Number(cents);
  return Number.isSafeInteger(minor) ? minor : null;
}

export function formatMoneyInput(minor) {
  const value = Number(minor);
  return Number.isSafeInteger(value) ? (value / 100).toFixed(2) : '';
}

export function MoneyInput({
  label,
  hint,
  error,
  valueMinor,
  onChangeMinor,
  id,
  ...rest
}) {
  const generatedId = useId();
  const inputId = id || generatedId;
  const [text, setText] = useState(() => formatMoneyInput(valueMinor));

  useEffect(() => {
    setText(formatMoneyInput(valueMinor));
  }, [valueMinor]);

  function handleChange(event) {
    const next = event.target.value;
    setText(next);
    onChangeMinor(parseMoneyInput(next));
  }

  function handleBlur() {
    const parsed = parseMoneyInput(text);
    if (parsed !== null) setText(formatMoneyInput(parsed));
  }

  const hintId = hint ? `${inputId}-hint` : undefined;
  const errorId = error ? `${inputId}-error` : undefined;

  return (
    <div className="field">
      {label ? (
        <label className="field__label" htmlFor={inputId}>
          {label}
        </label>
      ) : null}
      <input
        {...rest}
        id={inputId}
        className="input"
        type="text"
        inputMode="decimal"
        value={text}
        onChange={handleChange}
        onBlur={handleBlur}
        placeholder="0.00"
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={[hintId, errorId].filter(Boolean).join(' ') || undefined}
      />
      {hint ? (
        <span className="field__hint" id={hintId}>
          {hint}
        </span>
      ) : null}
      {error ? (
        <span className="field__error" id={errorId} role="alert">
          {error}
        </span>
      ) : null}
    </div>
  );
}

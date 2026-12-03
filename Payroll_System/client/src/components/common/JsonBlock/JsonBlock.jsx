export function JsonBlock({ label, value }) {
  return (
    <details className="json-block">
      <summary>{label}</summary>
      <pre>{value == null ? 'null' : JSON.stringify(value, null, 2)}</pre>
    </details>
  );
}

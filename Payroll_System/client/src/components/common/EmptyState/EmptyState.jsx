export function EmptyState({ title, description, action, level = 2 }) {
  const Heading = level === 1 ? 'h1' : 'h2';

  return (
    <div className="empty-state">
      <Heading>{title}</Heading>
      {description ? <p>{description}</p> : null}
      {action}
    </div>
  );
}

import { PageHeader } from '../components/common/PageHeader/PageHeader.jsx';

export function PlaceholderPage({ title, description, compact = false }) {
  if (compact) {
    return (
      <div className="stack">
        <h1>{title}</h1>
        {description ? <p>{description}</p> : null}
      </div>
    );
  }

  return (
    <div className="stack">
      <PageHeader title={title} description={description} />
      <div className="card">
        <p>This surface is scaffolded. Feature work lands in a later phase.</p>
      </div>
    </div>
  );
}

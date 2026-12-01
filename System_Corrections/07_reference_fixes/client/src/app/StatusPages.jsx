import { Link } from 'react-router-dom';

export function UnauthorizedPage() {
  return (
    <section className="page page-narrow">
      <p className="eyebrow">403</p>
      <h1>You don’t have access to this page</h1>
      <p>Your account is signed in, but this area is restricted to another role.</p>
      <Link className="button-secondary" to="/dashboard">Go to my dashboard</Link>
    </section>
  );
}

export function NotFoundPage() {
  return (
    <section className="page page-narrow">
      <p className="eyebrow">404</p>
      <h1>Page not found</h1>
      <p>The link may be old, or the record may have been removed.</p>
      <Link className="button-secondary" to="/dashboard">Go to my dashboard</Link>
    </section>
  );
}

export function SessionExpiredPage() {
  return (
    <section className="page page-narrow">
      <p className="eyebrow">Session expired</p>
      <h1>Please sign in again</h1>
      <p>Your session ended for security. You can return to the page you were viewing.</p>
      <Link className="button-primary" to="/login">Sign in</Link>
    </section>
  );
}

// Used only by the scaffold router. Replace each with the real feature page.
export function PlaceholderPage({ title, description }) {
  return (
    <section className="page">
      <header className="page-header">
        <p className="eyebrow">Scaffold</p>
        <h1>{title}</h1>
        <p>{description}</p>
      </header>
      <div className="card">
        <p>This route is wired. Build the feature page against the contract in 05_canonical_contracts.md.</p>
      </div>
    </section>
  );
}

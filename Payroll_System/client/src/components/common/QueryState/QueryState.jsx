import { Button } from '../../ui/Button/Button.jsx';
import { Skeleton } from '../../ui/Skeleton/Skeleton.jsx';
import { errorMessage } from '../../../utils/formErrors.js';

export function QueryState({ loading, error, onRetry, children, skeletonRows = 4 }) {
  if (loading) {
    return (
      <div className="stack" aria-busy="true" aria-label="Loading">
        {Array.from({ length: skeletonRows }, (_, index) => (
          <Skeleton key={index} height={38} />
        ))}
      </div>
    );
  }

  if (error?.status === 403) {
    return (
      <div className="empty-state" role="alert">
        <h2>You don&apos;t have access</h2>
        <p>This page is available to administrators only.</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="empty-state" role="alert">
        <h2>Could not load this page</h2>
        <p>{errorMessage(error)}</p>
        {onRetry ? (
          <Button variant="secondary" onClick={onRetry}>
            Try again
          </Button>
        ) : null}
      </div>
    );
  }

  return children;
}

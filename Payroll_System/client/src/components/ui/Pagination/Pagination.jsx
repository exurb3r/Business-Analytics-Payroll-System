import { Button } from '../Button/Button.jsx';

export function Pagination({ page, limit, total, onPageChange, disabled = false }) {
  const totalPages = Math.max(1, Math.ceil(total / Math.max(limit, 1)));
  const canPrevious = page > 1 && !disabled;
  const canNext = page < totalPages && !disabled;

  return (
    <nav className="pagination" aria-label="Pagination">
      <span>
        {total} result{total === 1 ? '' : 's'} · page {page} of {totalPages}
      </span>
      <Button
        size="sm"
        variant="ghost"
        disabled={!canPrevious}
        onClick={() => onPageChange(page - 1)}
      >
        Previous
      </Button>
      <Button
        size="sm"
        variant="ghost"
        disabled={!canNext}
        onClick={() => onPageChange(page + 1)}
      >
        Next
      </Button>
    </nav>
  );
}

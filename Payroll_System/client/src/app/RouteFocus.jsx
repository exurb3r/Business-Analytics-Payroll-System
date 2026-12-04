import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';

/**
 * Moves focus to the page heading after a route change and announces the new
 * page. Query-string changes (filters, pagination) do not steal focus.
 */
export function RouteFocus() {
  const { pathname } = useLocation();
  const [announcement, setAnnouncement] = useState('');

  useEffect(() => {
    if (import.meta.env.MODE !== 'test' && typeof window.scrollTo === 'function') {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    }

    const main = document.querySelector('main');
    const heading = main?.querySelector('h1') ?? document.querySelector('h1');
    if (!heading) return;

    heading.setAttribute('tabindex', '-1');
    heading.focus({ preventScroll: true });
    const title = heading.textContent?.trim();
    setAnnouncement(title ? `Navigated to ${title}` : 'Page loaded');
  }, [pathname]);

  return (
    <p className="sr-only" role="status" aria-live="polite">
      {announcement}
    </p>
  );
}

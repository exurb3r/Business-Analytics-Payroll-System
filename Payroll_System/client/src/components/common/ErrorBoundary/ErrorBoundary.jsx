import { Component } from 'react';

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error) {
    console.error('[ui] render error', error.name);
  }

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <main className="page">
        <div className="empty-state" role="alert">
          <h1>Something went wrong</h1>
          <p>Reload the page to try again. If it keeps happening, contact your administrator.</p>
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => window.location.reload()}
          >
            Reload
          </button>
        </div>
      </main>
    );
  }
}

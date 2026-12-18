import { Component } from 'react';

/** Last line of defence: a render crash shows a way out instead of a blank page. */
export default class ErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('Unhandled UI error', error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <main className="app app--narrow">
        <div className="card screen-message" role="alert">
          <h1 className="header__title">[ REBUS PUZZLE GAME ]</h1>
          <p>Something went wrong on this screen.</p>
          <button type="button" className="btn btn--primary" onClick={() => window.location.assign('/')}>
            Back to home
          </button>
        </div>
      </main>
    );
  }
}

const MESSAGES = {
  connecting: 'Connecting to live updates…',
  unavailable: 'Connection lost. Reconnecting…',
  disconnected: 'Disconnected. Reconnecting…',
  failed: 'Live updates are not supported on this network.',
  auth_failed: 'Could not join the live room. Try reloading.',
  misconfigured: 'Live updates are not set up on this site.',
};

export default function ConnectionBanner({ status, syncError, onRetry }) {
  if (syncError) {
    return (
      <div className="connection-banner connection-banner--error" role="alert">
        <span>Could not refresh the room: {syncError}</span>
        <button type="button" className="btn btn--small" onClick={onRetry}>
          Retry
        </button>
      </div>
    );
  }
  const message = MESSAGES[status];
  if (!message) return null;
  return (
    <p className="connection-banner" role="status">
      {message}
    </p>
  );
}

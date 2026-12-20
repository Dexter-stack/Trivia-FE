import { useCallback, useState } from 'react';
import { useAuth } from './AuthContext';

/** Google credential -> signed in (a guest's scores move to the account). */
export function useGoogleSignIn(onDone) {
  const { googleSignIn } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const onCredential = useCallback(
    async (credential) => {
      setBusy(true);
      setError(null);
      try {
        onDone?.(await googleSignIn(credential));
      } catch (err) {
        // e.g. 503 "Google sign-in is not configured."
        setError(err.errors?.credential?.[0] ?? err.message);
        setBusy(false);
      }
    },
    [googleSignIn, onDone],
  );

  return { onCredential, busy, error };
}

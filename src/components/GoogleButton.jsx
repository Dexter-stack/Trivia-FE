import { useEffect, useRef, useState } from 'react';

const GIS_SRC = 'https://accounts.google.com/gsi/client';
let loader = null;

/** Loads Google Identity Services once per page. */
function loadGoogle() {
  if (window.google?.accounts?.id) return Promise.resolve(window.google);
  loader ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = GIS_SRC;
    script.async = true;
    script.onload = () => resolve(window.google);
    script.onerror = () => {
      loader = null;
      reject(new Error('Could not load Google sign-in. Check your connection.'));
    };
    document.head.appendChild(script);
  });
  return loader;
}

export const googleClientId = () => import.meta.env.VITE_GOOGLE_CLIENT_ID || '';

/**
 * Google's own "Continue with Google" button. Hands the ID token (credential)
 * to onCredential; the server verifies it. Renders nothing unless
 * VITE_GOOGLE_CLIENT_ID is set (it must match the server's GOOGLE_CLIENT_ID).
 */
export default function GoogleButton({ onCredential, text = 'continue_with', disabled = false }) {
  const slot = useRef(null);
  const callback = useRef(onCredential);
  callback.current = onCredential;
  const [error, setError] = useState(null);
  const clientId = googleClientId();

  useEffect(() => {
    if (!clientId) return undefined;
    let live = true;
    loadGoogle()
      .then((google) => {
        if (!live || !slot.current) return;
        google.accounts.id.initialize({ client_id: clientId, callback: (res) => callback.current(res.credential) });
        google.accounts.id.renderButton(slot.current, {
          theme: 'outline',
          size: 'large',
          shape: 'pill',
          text,
          width: Math.min(slot.current.offsetWidth || 320, 400),
        });
      })
      .catch((err) => live && setError(err.message));
    return () => {
      live = false;
    };
  }, [clientId, text]);

  if (!clientId) return null;
  return (
    <div className={`google-btn${disabled ? ' is-busy' : ''}`}>
      <div ref={slot} className="google-btn__slot" />
      {error && <p className="form-error form-error--dark">{error}</p>}
    </div>
  );
}

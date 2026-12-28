import React, { useEffect, useRef, useState } from 'react';
import { Loader2, AlertCircle } from 'lucide-react';
import { apiFetch } from '../../services/apiClient.js';
import { campus } from '../../services/campus.js';

let gsiScriptPromise = null;

function loadGsiScript() {
  if (typeof window === 'undefined') return Promise.reject(new Error('No window'));
  if (window.google?.accounts?.id) return Promise.resolve(window.google);
  if (gsiScriptPromise) return gsiScriptPromise;

  gsiScriptPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(window.google));
      existing.addEventListener('error', () => reject(new Error('Failed to load Google Sign-In')));
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve(window.google);
    script.onerror = () => reject(new Error('Could not load Google Sign-In script'));
    document.head.appendChild(script);
  });

  return gsiScriptPromise;
}

export default function GoogleSignInButton({
  portal = 'student',
  googleClientId = '',
  onSuccess,
  onError,
  label = 'Continue with Google',
}) {
  const buttonContainerRef = useRef(null);
  const [gsiReady, setGsiReady] = useState(false);
  const [loading, setLoading] = useState(false);
  const [localError, setLocalError] = useState('');

  const reportError = (msg) => {
    setLocalError(msg);
    onError?.(msg);
  };

  useEffect(() => {
    if (!googleClientId) return;
    let active = true;

    loadGsiScript()
      .then((google) => {
        if (!active || !google?.accounts?.id || !buttonContainerRef.current) return;
        google.accounts.id.initialize({
          client_id: googleClientId,
          callback: async (response) => {
            if (!response?.credential) {
              reportError('Google sign-in was cancelled.');
              return;
            }
            setLocalError('');
            setLoading(true);
            try {
              const data = await apiFetch('/api/auth/google', {
                method: 'POST',
                body: JSON.stringify({ idToken: response.credential, portal }),
              });
              onSuccess?.(data);
            } catch (err) {
              reportError(err?.message || 'Google sign-in failed.');
            } finally {
              setLoading(false);
            }
          },
        });

        buttonContainerRef.current.innerHTML = '';
        google.accounts.id.renderButton(buttonContainerRef.current, {
          theme: 'outline',
          size: 'large',
          type: 'standard',
          shape: 'rectangular',
          text: 'continue_with',
          width: Math.min(340, buttonContainerRef.current.offsetWidth || 320),
        });
        setGsiReady(true);
      })
      .catch(() => {
        if (active) setGsiReady(false);
      });

    return () => {
      active = false;
    };
  }, [googleClientId, portal]);

  const handleRedirectOAuth = () => {
    setLocalError('');
    if (!googleClientId) {
      reportError('Google Sign-In is not configured yet (GOOGLE_CLIENT_ID missing on server).');
      return;
    }
    setLoading(true);
    window.location.assign(`/api/auth/google/start?portal=${encodeURIComponent(portal)}&campus=${encodeURIComponent(campus)}`);
  };

  return (
    <div className="space-y-2 w-full">
      {googleClientId && (
        <div
          ref={buttonContainerRef}
          className={`w-full flex justify-center ${gsiReady ? 'min-h-[42px]' : 'hidden'}`}
        />
      )}

      {(!gsiReady || !googleClientId) && (
        <button
          type="button"
          onClick={handleRedirectOAuth}
          disabled={loading}
          className="w-full py-2.5 px-4 rounded-[8px] border border-[#E0DFDC] dark:border-[#2D3238] bg-white dark:bg-[#1B1F23] hover:bg-[#F8FAFC] dark:hover:bg-[#252A30] text-sm font-medium text-[#191919] dark:text-[#E9ECEF] flex items-center justify-center gap-2.5 transition-colors cursor-pointer disabled:opacity-60"
        >
          {loading ? (
            <Loader2 className="w-4 h-4 animate-spin text-[#0A66C2]" />
          ) : (
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
              />
            </svg>
          )}
          <span>{loading ? 'Signing in with Google...' : label}</span>
        </button>
      )}

      {gsiReady && (
        <button
          type="button"
          onClick={handleRedirectOAuth}
          disabled={loading}
          className="w-full text-center text-[11px] text-[#65676B] dark:text-[#9AA0A6] hover:text-[#0A66C2] underline cursor-pointer"
        >
          Popup blocked? Continue via Google redirect
        </button>
      )}

      {localError && (
        <div className="p-2.5 rounded-[8px] bg-[#B24020]/10 border border-[#B24020]/30 text-xs text-[#B24020] flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{localError}</span>
        </div>
      )}
    </div>
  );
}

import { useEffect, useRef, useState } from "react";
import { startGoogleSignIn } from "../api/auth.api.js";
import { Button } from "@/components/ui/Button.jsx";

const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
let googleScriptPromise;

function loadGoogleIdentityScript() {
  if (window.google?.accounts?.id) {
    return Promise.resolve(window.google.accounts.id);
  }
  if (googleScriptPromise) return googleScriptPromise;

  googleScriptPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    const cleanup = () => {
      window.clearTimeout(timeout);
      script.removeEventListener("load", handleLoad);
      script.removeEventListener("error", handleError);
    };
    const handleError = () => {
      cleanup();
      script.remove();
      reject(new Error("Google sign-in did not load."));
    };
    const handleLoad = () => {
      if (!window.google?.accounts?.id) return handleError();
      cleanup();
      resolve(window.google.accounts.id);
    };
    const timeout = window.setTimeout(handleError, 15_000);
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.addEventListener("load", handleLoad, { once: true });
    script.addEventListener("error", handleError, { once: true });
    document.head.appendChild(script);
  }).catch((error) => {
    googleScriptPromise = null;
    throw error;
  });

  return googleScriptPromise;
}

/** Official Google Identity Services button backed by a server-verified ID token. */
export function GoogleSignInButton({
  onCredential,
  mode = "signin_with",
  disabled,
  resetKey = 0
}) {
  const buttonRef = useRef(null);
  const callbackRef = useRef(onCredential);
  const activeRef = useRef(false);
  const [retry, setRetry] = useState(0);
  const [failed, setFailed] = useState(null);
  const revision = `${resetKey}:${retry}`;
  useEffect(() => {
    callbackRef.current = onCredential;
  }, [onCredential]);

  useEffect(() => {
    if (!clientId || !buttonRef.current) return undefined;
    let mounted = true;
    const buttonElement = buttonRef.current;

    Promise.all([loadGoogleIdentityScript(), startGoogleSignIn()])
      .then(([identity, nonce]) => {
        if (!mounted || !buttonElement) return;
        identity.initialize({
          client_id: clientId,
          nonce,
          callback: async ({ credential }) => {
            if (!mounted || !credential || activeRef.current) return;
            activeRef.current = true;
            try {
              await callbackRef.current?.(credential);
            } catch {
              if (mounted) setFailed(revision);
            } finally {
              activeRef.current = false;
            }
          }
        });
        identity.renderButton(buttonElement, {
          type: "standard",
          theme: "outline",
          size: "large",
          text: mode,
          shape: "rectangular",
          width: Math.min(360, buttonElement.clientWidth || 360),
          logo_alignment: "left"
        });
      })
      .catch(() => {
        if (mounted) setFailed(revision);
      });

    return () => {
      mounted = false;
      buttonElement.replaceChildren();
    };
  }, [mode, revision]);

  if (!clientId) return null;

  return (
    <div className="min-w-0 space-y-2">
      <div
        ref={buttonRef}
        aria-label="Continue with Google"
        aria-disabled={Boolean(disabled)}
        inert={Boolean(disabled)}
        className={
          disabled
            ? "pointer-events-none w-full min-w-0 opacity-60"
            : "w-full min-w-0"
        }
      />
      {failed === revision ? (
        <div className="flex flex-wrap items-center gap-2">
          <p role="alert" className="text-destructive text-xs">
            Google sign-in is temporarily unavailable.
          </p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setRetry((value) => value + 1)}
          >
            Retry Google sign-in
          </Button>
        </div>
      ) : null}
    </div>
  );
}

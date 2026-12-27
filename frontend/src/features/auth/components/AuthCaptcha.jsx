import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button.jsx";

const siteKey = import.meta.env.VITE_RECAPTCHA_V2_SITE_KEY;
let recaptchaScriptPromise;

function loadRecaptchaScript() {
  if (window.grecaptcha?.render) return Promise.resolve(window.grecaptcha);
  if (recaptchaScriptPromise) return recaptchaScriptPromise;

  recaptchaScriptPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    const callbackName = "ascendraRecaptchaReady";
    const cleanup = () => {
      window.clearTimeout(timeout);
      delete window[callbackName];
      script.removeEventListener("error", handleError);
    };
    const handleError = () => {
      cleanup();
      script.remove();
      reject(new Error("The CAPTCHA service did not load."));
    };
    const timeout = window.setTimeout(handleError, 15_000);
    window[callbackName] = () => {
      if (!window.grecaptcha?.render) return handleError();
      cleanup();
      resolve(window.grecaptcha);
    };
    script.src = `https://www.google.com/recaptcha/api.js?onload=${callbackName}&render=explicit`;
    script.async = true;
    script.defer = true;
    script.addEventListener("error", handleError, { once: true });
    document.head.appendChild(script);
  }).catch((error) => {
    recaptchaScriptPromise = null;
    throw error;
  });

  return recaptchaScriptPromise;
}

/** Google reCAPTCHA v2 checkbox; the backend independently verifies each token. */
export function AuthCaptcha({ onToken, resetKey = 0 }) {
  const containerRef = useRef(null);
  const [retry, setRetry] = useState(0);
  const revision = `${resetKey}:${retry}`;
  const [loadErrorState, setLoadError] = useState(null);
  const loadError =
    loadErrorState?.revision === revision ? loadErrorState.message : "";

  useEffect(() => {
    const container = containerRef.current;
    if (!siteKey || !container) {
      onToken?.(null);
      return undefined;
    }

    let mounted = true;
    let widgetId;
    const widget = document.createElement("div");
    container.replaceChildren(widget);
    onToken?.(null);
    const fail = () => {
      if (!mounted) return;
      onToken?.(null);
      setLoadError({
        revision,
        message:
          "Human verification couldn’t load. Check your connection and try again."
      });
    };

    loadRecaptchaScript()
      .then((grecaptcha) => {
        grecaptcha.ready(() => {
          if (!mounted) return;
          try {
            widgetId = grecaptcha.render(widget, {
              sitekey: siteKey,
              size: container.clientWidth < 304 ? "compact" : "normal",
              callback: (token) => {
                if (mounted) onToken?.(token);
              },
              "expired-callback": () => {
                if (mounted) onToken?.(null);
              },
              "error-callback": fail
            });
          } catch {
            fail();
          }
        });
      })
      .catch(fail);

    return () => {
      mounted = false;
      if (widgetId !== undefined && window.grecaptcha?.reset) {
        window.grecaptcha.reset(widgetId);
      }
      widget.remove();
      onToken?.(null);
    };
  }, [onToken, revision]);

  if (!siteKey) {
    return import.meta.env.PROD ? (
      <section
        role="group"
        aria-labelledby="auth-captcha-title"
        aria-describedby="auth-captcha-description"
        className="min-w-0 space-y-2"
      >
        <div>
          <p
            id="auth-captcha-title"
            className="text-foreground text-sm font-medium"
          >
            Security check
          </p>
          <p
            id="auth-captcha-description"
            className="text-muted-foreground text-xs leading-5"
          >
            This check is required to protect your account and prevent automated
            requests.
          </p>
        </div>
        <p role="alert" className="text-destructive text-sm leading-6">
          Human verification is not configured for this deployment.
        </p>
      </section>
    ) : null;
  }

  return (
    <section
      role="group"
      aria-labelledby="auth-captcha-title"
      aria-describedby="auth-captcha-description"
      className="min-w-0 space-y-2"
    >
      <div>
        <p
          id="auth-captcha-title"
          className="text-foreground text-sm font-medium"
        >
          Security check
        </p>
        <p
          id="auth-captcha-description"
          className="text-muted-foreground text-xs leading-5"
        >
          This check is required to protect your account and prevent automated
          requests.
        </p>
      </div>
      <div
        ref={containerRef}
        className="min-h-[78px] max-w-full overflow-x-auto"
      />
      {loadError ? (
        <div className="space-y-2">
          <p role="alert" className="text-destructive text-xs leading-5">
            {loadError}
          </p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setRetry((value) => value + 1)}
          >
            Retry verification
          </Button>
        </div>
      ) : null}
    </section>
  );
}

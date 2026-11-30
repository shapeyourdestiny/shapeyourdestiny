"use client";

import { useEffect, useRef, useImperativeHandle, forwardRef } from "react";

/**
 * Cloudflare Turnstile CAPTCHA component.
 *
 * @param {Object} props
 * @param {function} props.onVerify - Callback with token when verification succeeds
 * @param {function} props.onError - Callback when verification fails (optional)
 * @param {function} props.onExpire - Callback when token expires (optional)
 * @param {"light" | "dark" | "auto"} props.theme - Widget theme
 * @param {"normal" | "compact"} props.size - Widget size
 * @param {React.Ref} ref - Ref to access getResponse() method
 */
const Turnstile = forwardRef(function Turnstile({
  onVerify,
  onError,
  onExpire,
  theme = "auto",
  size = "normal",
}, ref) {
  const containerRef = useRef(null);
  const widgetIdRef = useRef(null);

  // Use refs for callbacks to avoid re-rendering the widget
  const onVerifyRef = useRef(onVerify);
  const onErrorRef = useRef(onError);
  const onExpireRef = useRef(onExpire);

  // Expose getResponse method via ref
  useImperativeHandle(ref, () => ({
    getResponse: () => {
      if (widgetIdRef.current !== null && window.turnstile) {
        return window.turnstile.getResponse(widgetIdRef.current);
      }
      return null;
    },
    reset: () => {
      if (widgetIdRef.current !== null && window.turnstile) {
        window.turnstile.reset(widgetIdRef.current);
      }
    },
  }), []);

  // Keep refs up to date
  useEffect(() => {
    onVerifyRef.current = onVerify;
    onErrorRef.current = onError;
    onExpireRef.current = onExpire;
  }, [onVerify, onError, onExpire]);

  useEffect(() => {
    const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

    if (!siteKey) {
      console.warn("NEXT_PUBLIC_TURNSTILE_SITE_KEY not configured");
      return;
    }

    // Load the Turnstile script if not already loaded
    if (!window.turnstile) {
      const script = document.createElement("script");
      script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.async = true;
      script.defer = true;
      script.onload = () => renderWidget();
      document.head.appendChild(script);
    } else {
      renderWidget();
    }

    function renderWidget() {
      if (!containerRef.current || widgetIdRef.current !== null) return;

      widgetIdRef.current = window.turnstile.render(containerRef.current, {
        sitekey: siteKey,
        theme,
        size,
        callback: (token) => {
          onVerifyRef.current?.(token);
        },
        "error-callback": () => {
          onErrorRef.current?.();
        },
        "expired-callback": () => {
          onExpireRef.current?.();
          // Auto-refresh the widget
          if (widgetIdRef.current !== null) {
            window.turnstile.reset(widgetIdRef.current);
          }
        },
      });
    }

    return () => {
      if (widgetIdRef.current !== null && window.turnstile) {
        window.turnstile.remove(widgetIdRef.current);
        widgetIdRef.current = null;
      }
    };
  }, [theme, size]); // Only re-render if theme or size changes

  return <div ref={containerRef} />;
});

export default Turnstile;

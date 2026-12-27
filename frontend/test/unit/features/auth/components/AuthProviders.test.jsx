import {
  act,
  fireEvent,
  render,
  screen,
  waitFor
} from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";

vi.mock("@/features/auth/api/auth.api.js", () => ({
  startGoogleSignIn: vi.fn().mockResolvedValue("server-nonce")
}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  document.querySelectorAll('script[src*="google.com"]').forEach((script) => {
    script.remove();
  });
});

test("waits for Google's reCAPTCHA callback and renders a fresh widget after reset", async () => {
  vi.stubEnv("VITE_RECAPTCHA_V2_SITE_KEY", "test-site-key");
  const { AuthCaptcha } =
    await import("@/features/auth/components/AuthCaptcha.jsx");
  const onToken = vi.fn();
  const { rerender } = render(<AuthCaptcha onToken={onToken} />);
  const script = document.querySelector('script[src*="/recaptcha/api.js"]');
  const callback = new URL(script.src).searchParams.get("onload");
  const grecaptcha = {
    ready: (onReady) => onReady(),
    render: vi.fn().mockReturnValue(0),
    reset: vi.fn()
  };
  vi.stubGlobal("grecaptcha", grecaptcha);

  await act(async () => window[callback]());
  const [firstWidget, options] = grecaptcha.render.mock.calls[0];
  expect(options.sitekey).toBe("test-site-key");
  expect(
    screen.getByRole("group", { name: "Security check" })
  ).toHaveTextContent("required to protect your account");
  options.callback("captcha-token");
  expect(onToken).toHaveBeenLastCalledWith("captcha-token");

  rerender(<AuthCaptcha onToken={onToken} resetKey={1} />);
  await waitFor(() => expect(grecaptcha.render).toHaveBeenCalledTimes(2));
  expect(grecaptcha.reset).toHaveBeenCalledWith(0);
  expect(grecaptcha.render.mock.calls[1][0]).not.toBe(firstWidget);
  expect(onToken).toHaveBeenLastCalledWith(null);
});

test("can retry the Google script and initializes with the server nonce", async () => {
  vi.stubEnv("VITE_GOOGLE_CLIENT_ID", "test-client-id");
  const { GoogleSignInButton } =
    await import("@/features/auth/components/GoogleSignInButton.jsx");
  const onCredential = vi.fn();
  render(<GoogleSignInButton onCredential={onCredential} />);
  const getScript = () => document.querySelector('script[src*="/gsi/client"]');
  fireEvent.error(getScript());
  fireEvent.click(
    await screen.findByRole("button", { name: "Retry Google sign-in" })
  );

  const id = { initialize: vi.fn(), renderButton: vi.fn() };
  vi.stubGlobal("google", { accounts: { id } });
  fireEvent.load(getScript());
  await waitFor(() => expect(id.renderButton).toHaveBeenCalledOnce());
  const [config] = id.initialize.mock.calls[0];
  expect(config).toMatchObject({
    client_id: "test-client-id",
    nonce: "server-nonce"
  });
  await act(async () => config.callback({ credential: "google-credential" }));
  expect(onCredential).toHaveBeenCalledWith("google-credential");
});

import { BrandMark } from "@/components/ui/BrandMark.jsx";
import { Link } from "react-router";
import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  ShieldCheck,
  TrendingUp
} from "@/components/ui/icons.jsx";
import { APP_NAME } from "@/config/constants.js";
import "./auth-experience.css";

/** A shared, focused shell for sign-in, registration and account recovery. */
export function AuthExperience({ mode, children, path }) {
  const getStartedHref = path ? `/get-started?path=${path}` : "/get-started";
  const registering = mode === "register";
  const recovery = ["forgot-password", "reset-password"].includes(mode);
  const pageTitle =
    mode === "forgot-password"
      ? "Reset your password"
      : mode === "reset-password"
        ? "Choose a new password"
        : registering
          ? "Create your account"
          : "Welcome back";
  const pageDescription =
    mode === "forgot-password"
      ? "Enter the email address linked to your account. We will send instructions if we find a match."
      : mode === "reset-password"
        ? "Choose a new password to secure your account and continue where you left off."
        : registering
          ? "Create one personal account for learning, training, and your organisation journey."
          : "Sign in to continue to your applications, organisation, and learning workspace.";
  const eyebrow = recovery
    ? "Account recovery"
    : registering
      ? "Get started with Ascendra"
      : "Your learning workspace";
  const privacyNote = registering
    ? "A personal account does not automatically grant organisation membership or trainer approval."
    : recovery
      ? "For your privacy, we will not reveal whether an email address has an account."
      : "Your available workspace reflects your current membership and review status.";

  return (
    <main className={`auth-experience auth-experience--${mode}`}>
      <aside className="auth-showcase" aria-label="Your Ascendra journey">
        <div
          className="auth-showcase-orb auth-showcase-orb--one"
          aria-hidden="true"
        />
        <div
          className="auth-showcase-orb auth-showcase-orb--two"
          aria-hidden="true"
        />
        <div className="auth-showcase-grid" aria-hidden="true" />

        <div className="auth-showcase-inner">
          <Link to="/" aria-label={`${APP_NAME} home`} className="auth-brand">
            <BrandMark />
            <span>{APP_NAME}</span>
          </Link>

          <div className="auth-showcase-content">
            <p className="auth-showcase-eyebrow">
              <span aria-hidden="true" />
              Learning &amp; development
            </p>
            <h2>
              {recovery ? (
                <>
                  A secure way
                  <br />
                  back to your journey.
                </>
              ) : (
                <>
                  Learning that
                  <br />
                  moves you forward.
                </>
              )}
            </h2>
            <p className="auth-showcase-description">
              {recovery
                ? "Regain access with a clear, private account recovery process."
                : "One connected space for learning, professional growth, and organisational progress."}
            </p>

            <div className="auth-preview" aria-hidden="true">
              <div className="auth-preview-heading">
                <span>Your learning journey</span>
                <span className="auth-preview-status">
                  <span />
                  In progress
                </span>
              </div>
              <div className="auth-preview-course">
                <span className="auth-preview-course-icon">
                  <BookOpen size={20} />
                </span>
                <span className="auth-preview-course-copy">
                  <strong>Leadership essentials</strong>
                  <span>Module 3 · Leading with confidence</span>
                </span>
                <ArrowUpRight size={17} className="auth-preview-arrow" />
              </div>
              <div className="auth-preview-progress">
                <span />
              </div>
              <div className="auth-preview-summary">
                <span>3 of 5 modules complete</span>
                <strong>60%</strong>
              </div>
              <div className="auth-preview-footer">
                <span>
                  <CheckCircle2 size={15} />A clear path to your next goal
                </span>
                <TrendingUp size={17} />
              </div>
            </div>
          </div>

          <p className="auth-showcase-footer">
            <span aria-hidden="true" />
            Learn. Teach. Grow.
          </p>
        </div>
      </aside>

      <section className="auth-content">
        <div className="auth-content-topbar">
          <Link to={getStartedHref} className="auth-back-link">
            <ArrowLeft size={15} aria-hidden="true" />
            <span>Get started</span>
          </Link>

          <Link
            to="/"
            aria-label={`${APP_NAME} home`}
            className="auth-mobile-brand"
          >
            <BrandMark />
            <span>{APP_NAME}</span>
          </Link>

          <span className="auth-private-label">
            <ShieldCheck size={14} aria-hidden="true" />
            Private account access
          </span>
        </div>

        <div className="auth-panel-container">
          <header className="auth-page-heading">
            <p className="auth-page-eyebrow">{eyebrow}</p>
            <h1>{pageTitle}</h1>
            <p className="auth-page-description">{pageDescription}</p>
          </header>

          <div className="auth-form-card">{children}</div>

          <p className="auth-privacy-note">
            <ShieldCheck size={15} aria-hidden="true" />
            <span>{privacyNote}</span>
          </p>
        </div>
      </section>
    </main>
  );
}

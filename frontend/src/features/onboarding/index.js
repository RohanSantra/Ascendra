/**
 * Ascendra onboarding feature exports.
 *
 * Keep feature-level imports centralized here so route definitions and
 * other features do not need to depend on internal directory structure.
 */

// Pages
export { GetStartedPage } from "./pages/GetStartedPage.jsx";

// Components
export { OnboardingHeader } from "./components/OnboardingHeader.jsx";
export { OnboardingProgress } from "./components/OnboardingProgress.jsx";
export { OnboardingStepLayout } from "./components/OnboardingStepLayout.jsx";
export { OnboardingPathSelector } from "./components/OnboardingPathSelector.jsx";
export { OnboardingNavigation } from "./components/OnboardingNavigation.jsx";
export { OnboardingStatusCard } from "./components/OnboardingStatusCard.jsx";
export { OnboardingResumeCard } from "./components/OnboardingResumeCard.jsx";
export { CancelOnboardingDialog } from "./components/CancelOnboardingDialog.jsx";
export { IndividualOnboarding } from "./components/IndividualOnboarding.jsx";
export { TrainerOnboarding } from "./components/TrainerOnboarding.jsx";
export { OrganizationOnboarding } from "./components/OrganizationOnboarding.jsx";

// Hooks
export { useOnboardingProgress } from "./hooks/useOnboardingProgress.js";
export { useOnboardingStatus } from "./hooks/useOnboardingStatus.js";

// Utilities
export {
  ONBOARDING_PATHS,
  getOnboardingStorageKey,
  sanitizeOnboardingDraft,
  readOnboardingProgress,
  writeOnboardingProgress,
  clearOnboardingProgress,
  claimAnonymousOnboardingProgress
} from "./utils/onboardingProgress.js";

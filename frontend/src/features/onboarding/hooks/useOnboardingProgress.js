import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuthStore } from "@/stores/auth.store.js";
import {
  ONBOARDING_PATHS,
  claimAnonymousOnboardingProgress,
  clearOnboardingProgress,
  readOnboardingProgress,
  writeOnboardingProgress,
  sanitizeOnboardingDraft
} from "@/features/onboarding/utils/onboardingProgress.js";

const emptyProgress = () => ({ path: null, step: 0, draft: {} });

/** Only local journey selection, step position and safe drafts live here. */
export function useOnboardingProgress({
  organizationId = null,
  path: requestedPath = null
} = {}) {
  const user = useAuthStore((state) => state.user);
  const authStatus = useAuthStore((state) => state.status);
  const owner =
    authStatus === "authenticated"
      ? user?.id
      : authStatus === "anonymous"
        ? null
        : undefined;
  const validPath = Object.values(ONBOARDING_PATHS).includes(requestedPath)
    ? requestedPath
    : null;
  const scope = JSON.stringify([owner, organizationId, validPath]);
  const saved = useMemo(() => {
    if (owner === undefined) return emptyProgress();
    const stored = readOnboardingProgress(owner) ?? emptyProgress();
    if (!organizationId && !validPath) return stored;
    const path = validPath ?? "individual";
    if (
      stored.path === path &&
      (!organizationId ||
        stored.draft?.selectedOrganizationId === organizationId)
    )
      return stored;
    return {
      path,
      step: 1,
      draft: organizationId ? { selectedOrganizationId: organizationId } : {}
    };
  }, [owner, organizationId, validPath]);
  const [state, setState] = useState({
    scope: null,
    progress: emptyProgress()
  });
  const progress = state.scope === scope ? state.progress : saved;
  const isRestored = owner !== undefined;
  const setProgress = useCallback(
    (update) => {
      setState((current) => {
        const base = current.scope === scope ? current.progress : saved;
        const next = typeof update === "function" ? update(base) : update;
        return {
          scope,
          progress: { ...next, draft: sanitizeOnboardingDraft(next.draft) }
        };
      });
    },
    [scope, saved]
  );

  useEffect(() => {
    if (isRestored) {
      if (!progress.path && !Object.keys(progress.draft).length)
        clearOnboardingProgress(owner);
      else writeOnboardingProgress(progress, owner);
    }
  }, [isRestored, progress, owner]);

  const setPath = useCallback(
    (path) => {
      if (!Object.values(ONBOARDING_PATHS).includes(path)) return;
      setProgress((current) =>
        current.path === path ? current : { path, step: 0, draft: {} }
      );
    },
    [setProgress]
  );
  const setStep = useCallback(
    (step) => {
      if (!Number.isInteger(step) || step < 0) return;
      setProgress((current) => ({ ...current, step }));
    },
    [setProgress]
  );
  const updateDraft = useCallback(
    (updates) => {
      if (!updates || typeof updates !== "object" || Array.isArray(updates))
        return;
      setProgress((current) => ({
        ...current,
        draft: { ...current.draft, ...updates }
      }));
    },
    [setProgress]
  );
  const saveAndExit = useCallback(
    () => isRestored && writeOnboardingProgress(progress, owner),
    [isRestored, progress, owner]
  );
  const discardDraft = useCallback(() => {
    if (!isRestored) return false;
    clearOnboardingProgress(owner);
    setProgress(emptyProgress());
    return true;
  }, [isRestored, owner, setProgress]);
  const claimAnonymousProgress = useCallback(() => {
    if (!owner) return null;
    const claimed = claimAnonymousOnboardingProgress(owner);
    if (claimed) setProgress((current) => (current.path ? current : claimed));
    return claimed;
  }, [owner, setProgress]);
  return {
    ...progress,
    isRestored,
    isAuthenticated: Boolean(owner),
    setPath,
    setStep,
    updateDraft,
    saveAndExit,
    discardDraft,
    claimAnonymousProgress
  };
}

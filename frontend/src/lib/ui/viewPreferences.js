import { useSyncExternalStore } from "react";

const DEFAULT_VIEW_KEY = "ascendra:view-default";
const TABLE_DENSITY_KEY = "ascendra:table-density";
const VIEW_PREFIX = "ascendra:view:";
const DEFAULT_VIEW_EVENT = "ascendra:default-view-change";
const DENSITY_EVENT = "ascendra:table-density-change";
const views = new Set(["list", "grid"]);
const densities = new Set(["comfortable", "compact"]);

function readPreference(key, allowed, fallback) {
  if (typeof window === "undefined") return fallback;
  try {
    const value = window.localStorage.getItem(key);
    return allowed.has(value) ? value : fallback;
  } catch {
    return fallback;
  }
}

function writePreference(key, value, eventName) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Keep the current session usable if browser storage is unavailable.
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(eventName, { detail: value }));
  }
}

export function readDefaultCollectionView() {
  return readPreference(DEFAULT_VIEW_KEY, views, null);
}

export function saveDefaultCollectionView(value) {
  if (views.has(value))
    writePreference(DEFAULT_VIEW_KEY, value, DEFAULT_VIEW_EVENT);
}

export function clearCollectionViewOverrides() {
  if (typeof window === "undefined") return;
  try {
    for (let index = window.localStorage.length - 1; index >= 0; index -= 1) {
      const key = window.localStorage.key(index);
      if (key?.startsWith(VIEW_PREFIX)) window.localStorage.removeItem(key);
    }
  } catch {
    // The default still applies to collections without a saved override.
  }
  window.dispatchEvent(
    new CustomEvent(DEFAULT_VIEW_EVENT, {
      detail: readDefaultCollectionView()
    })
  );
}

export function readTableDensity() {
  return readPreference(TABLE_DENSITY_KEY, densities, "comfortable");
}

export function saveTableDensity(value) {
  if (densities.has(value))
    writePreference(TABLE_DENSITY_KEY, value, DENSITY_EVENT);
}

export function useTableDensity() {
  return useSyncExternalStore(
    (onChange) => {
      if (typeof window === "undefined") return () => {};
      window.addEventListener(DENSITY_EVENT, onChange);
      window.addEventListener("storage", onChange);
      return () => {
        window.removeEventListener(DENSITY_EVENT, onChange);
        window.removeEventListener("storage", onChange);
      };
    },
    readTableDensity,
    () => "comfortable"
  );
}

export const collectionViewStoragePrefix = VIEW_PREFIX;
export const collectionViewPreferenceEvent = DEFAULT_VIEW_EVENT;

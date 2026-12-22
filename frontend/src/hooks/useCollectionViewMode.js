import { useEffect, useState } from "react";
import {
  collectionViewPreferenceEvent,
  collectionViewStoragePrefix,
  readDefaultCollectionView
} from "@/lib/ui/viewPreferences.js";

const allowed = new Set(["list", "grid"]);

function readMode(key, fallback) {
  if (typeof window === "undefined") return fallback;
  try {
    const value = window.localStorage.getItem(
      collectionViewStoragePrefix + key
    );
    return allowed.has(value)
      ? value
      : (readDefaultCollectionView() ?? fallback);
  } catch {
    return fallback;
  }
}

/** Keeps a person's preferred result layout without storing private records. */
export function useCollectionViewMode(key, fallback = "list") {
  const [mode, setMode] = useState(() => readMode(key, fallback));
  useEffect(() => {
    const applyDefaultWhenUnspecified = () => {
      try {
        if (!window.localStorage.getItem(collectionViewStoragePrefix + key)) {
          setMode(readDefaultCollectionView() ?? fallback);
        }
      } catch {
        setMode(readDefaultCollectionView() ?? fallback);
      }
    };
    window.addEventListener(
      collectionViewPreferenceEvent,
      applyDefaultWhenUnspecified
    );
    window.addEventListener("storage", applyDefaultWhenUnspecified);
    return () => {
      window.removeEventListener(
        collectionViewPreferenceEvent,
        applyDefaultWhenUnspecified
      );
      window.removeEventListener("storage", applyDefaultWhenUnspecified);
    };
  }, [key, fallback]);

  const updateMode = (next) => {
    if (!allowed.has(next)) return;
    setMode(next);
    try {
      window.localStorage.setItem(collectionViewStoragePrefix + key, next);
    } catch {
      // The chosen layout still works for this visit when storage is unavailable.
    }
  };
  return [mode, updateMode];
}

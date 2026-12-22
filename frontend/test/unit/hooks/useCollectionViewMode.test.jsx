import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { useCollectionViewMode } from "@/hooks/useCollectionViewMode.js";
import {
  clearCollectionViewOverrides,
  saveDefaultCollectionView
} from "@/lib/ui/viewPreferences.js";

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

test("changes the global default without replacing an explicit page override", () => {
  const courses = renderHook(() => useCollectionViewMode("courses"));
  const enrollments = renderHook(() => useCollectionViewMode("enrollments"));
  act(() => courses.result.current[1]("list"));
  act(() => saveDefaultCollectionView("grid"));

  expect(courses.result.current[0]).toBe("list");
  expect(enrollments.result.current[0]).toBe("grid");
  act(clearCollectionViewOverrides);
  expect(courses.result.current[0]).toBe("grid");
});

test("resetting without a global default restores the page fallback", () => {
  const { result } = renderHook(() => useCollectionViewMode("courses", "grid"));
  act(() => result.current[1]("list"));
  expect(result.current[0]).toBe("list");
  act(clearCollectionViewOverrides);
  expect(result.current[0]).toBe("grid");
});

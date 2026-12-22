import {
  cleanup,
  fireEvent,
  render,
  screen,
  within
} from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { QueryState } from "@/components/shared/QueryState.jsx";
import { ApiError, normalizeApiError } from "@/lib/api/apiError.js";

afterEach(cleanup);

test("a failed section explains a connection problem once and retries in place", () => {
  const refetch = vi.fn();
  render(
    <QueryState
      label="Loading your learning dashboard..."
      query={{
        isError: true,
        error: normalizeApiError({
          code: "ERR_NETWORK",
          message: "Network Error"
        }),
        refetch
      }}
    />
  );

  const alert = screen.getByRole("alert");
  expect(within(alert).getByRole("heading")).toHaveTextContent(
    "Couldn’t load your learning dashboard"
  );
  expect(
    within(alert).getByText(/check your internet connection/i)
  ).toBeVisible();
  expect(alert).not.toHaveTextContent("Network Error");
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(refetch).toHaveBeenCalledOnce();
});

test("a failed refresh preserves loaded content and prevents another retry while busy", () => {
  render(
    <QueryState
      query={{ isError: true, data: [], isFetching: true, refetch: vi.fn() }}
    >
      <span>Previous results</span>
    </QueryState>
  );

  expect(screen.getByRole("status")).toHaveTextContent(
    /last loaded information/
  );
  expect(screen.getByText("Previous results")).toBeVisible();
  expect(screen.getByRole("button", { name: "Trying again…" })).toBeDisabled();
});

test("server failures hide diagnostics but access failures keep actionable explanations", () => {
  const { rerender } = render(
    <QueryState
      query={{
        isError: true,
        error: new ApiError({ status: 500, message: "internal diagnostics" })
      }}
    />
  );
  expect(screen.getByRole("alert")).not.toHaveTextContent(
    "internal diagnostics"
  );
  expect(screen.getByRole("alert")).toHaveTextContent(/try again in a moment/i);

  rerender(
    <QueryState
      query={{
        isError: true,
        error: new ApiError({
          status: 403,
          message: "An active enrollment is required."
        })
      }}
    />
  );
  expect(screen.getByRole("alert")).toHaveTextContent(
    "An active enrollment is required."
  );
});

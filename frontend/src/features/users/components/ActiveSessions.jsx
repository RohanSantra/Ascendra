import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  CircleAlert,
  Clock3,
  MapPin,
  Monitor,
  RefreshCw,
  ShieldCheck
} from "@/components/ui/icons.jsx";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog.jsx";
import { Card } from "@/components/ui/Card.jsx";
import { Skeleton } from "@/components/ui/Skeleton.jsx";
import { Badge } from "@/components/ui/Badge.jsx";
import { Button } from "@/components/ui/Button.jsx";
import {
  listActiveSessions,
  revokeSession
} from "@/features/auth/api/auth.api.js";

function describeDevice(session) {
  if (session.device) return session.device;
  const agent = session.userAgent ?? "";
  const browser = /Edg\//.test(agent)
    ? "Microsoft Edge"
    : /Firefox\//.test(agent)
      ? "Firefox"
      : /Chrome\//.test(agent)
        ? "Chrome"
        : /Safari\//.test(agent)
          ? "Safari"
          : "Unknown browser";
  const platform = /iPhone|iPad/.test(agent)
    ? "iOS"
    : /Android/.test(agent)
      ? "Android"
      : /Windows/.test(agent)
        ? "Windows"
        : /Mac OS/.test(agent)
          ? "macOS"
          : /Linux/.test(agent)
            ? "Linux"
            : "Device";
  return `${browser} on ${platform}`;
}

function formatSessionDate(value) {
  if (!value) return "Not available";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Not available"
    : new Intl.DateTimeFormat(undefined, {
        dateStyle: "medium",
        timeStyle: "short"
      }).format(date);
}

export function ActiveSessions() {
  const client = useQueryClient();
  const [selected, setSelected] = useState(null);
  const query = useQuery({
    queryKey: ["account-active-sessions"],
    queryFn: listActiveSessions,
    staleTime: 30_000
  });
  const mutation = useMutation({
    mutationFn: revokeSession,
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["account-active-sessions"] });
      setSelected(null);
      toast.success("Device signed out.");
    },
    onError: (error) => {
      toast.error(error?.message ?? "Unable to sign out that device.");
    }
  });

  return (
    <>
      <Card className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="font-semibold">Devices signed in</h3>
            <p className="text-muted-foreground mt-1 max-w-2xl text-sm leading-6">
              Review active sessions and sign out devices you no longer use.
              Signing out a device ends its access to your account.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={query.isFetching}
            onClick={() => query.refetch()}
          >
            <RefreshCw
              size={15}
              className={query.isFetching ? "animate-spin" : ""}
              aria-hidden="true"
            />
            Refresh
          </Button>
        </div>

        {query.isPending ? (
          <div
            role="status"
            aria-live="polite"
            className="divide-border divide-y"
          >
            {Array.from({ length: 3 }, (_, index) => (
              <div
                key={index}
                className="flex min-w-0 items-center justify-between gap-3 py-4 first:pt-0 last:pb-0"
                aria-hidden="true"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <Skeleton className="size-10 shrink-0 rounded-xl" />
                  <div className="min-w-0 space-y-2">
                    <Skeleton className="h-4 w-40 max-w-full" />
                    <Skeleton className="h-3 w-52 max-w-full" />
                  </div>
                </div>
                <Skeleton className="h-9 w-24 shrink-0 rounded-lg" />
              </div>
            ))}
            <span className="sr-only">Loading active devices…</span>
          </div>
        ) : null}

        {query.isError && query.data === undefined ? (
          <div
            role="alert"
            className="border-destructive/20 bg-destructive/5 flex items-start gap-3 rounded-xl border p-4"
          >
            <CircleAlert
              size={18}
              className="text-destructive mt-0.5 shrink-0"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <p className="text-sm font-semibold">
                Could not load your active devices
              </p>
              <p className="text-muted-foreground mt-1 text-sm">
                Refresh to try again. You can still use “Sign out everywhere”
                below if you need to secure the account now.
              </p>
            </div>
          </div>
        ) : null}

        {query.isError && query.data !== undefined ? (
          <div className="border-warning/25 bg-warning/5 text-muted-foreground flex flex-wrap items-center justify-between gap-3 rounded-xl border px-3.5 py-3 text-xs">
            <span>Couldn’t refresh devices. Showing the last loaded list.</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={query.isFetching}
              onClick={() => query.refetch()}
            >
              Try again
            </Button>
          </div>
        ) : null}

        {!query.isPending && query.data?.length === 0 ? (
          <p className="text-muted-foreground rounded-xl border border-dashed p-5 text-sm">
            No active device sessions were found.
          </p>
        ) : null}

        {!query.isPending && query.data?.length > 0 ? (
          <ul className="divide-border divide-y">
            {query.data.map((session) => (
              <li
                key={session.id}
                className="flex min-w-0 flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <span className="bg-muted text-secondary grid size-10 shrink-0 place-items-center rounded-xl">
                    <Monitor size={18} aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-sm font-semibold">
                        {describeDevice(session)}
                      </h4>
                      {session.isCurrent && (
                        <Badge tone="success">This device</Badge>
                      )}
                    </div>
                    <div className="text-muted-foreground mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs">
                      <span className="inline-flex items-center gap-1.5">
                        <Clock3 size={13} aria-hidden="true" />
                        Last active {formatSessionDate(session.lastUsedAt)}
                      </span>
                      {session.ipAddress && (
                        <span className="inline-flex items-center gap-1.5">
                          <MapPin size={13} aria-hidden="true" />
                          {session.ipAddress}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                {!session.isCurrent && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="w-full sm:w-auto"
                    aria-label={`Sign out ${describeDevice(session)}`}
                    disabled={mutation.isPending}
                    onClick={() => setSelected(session)}
                  >
                    Sign out
                  </Button>
                )}
              </li>
            ))}
          </ul>
        ) : null}

        <p className="text-muted-foreground border-border flex items-start gap-2 border-t pt-4 text-xs leading-5">
          <ShieldCheck
            size={15}
            className="text-secondary mt-0.5 shrink-0"
            aria-hidden="true"
          />
          Device details are based on your browser and network connection.
        </p>
      </Card>

      <ConfirmDialog
        open={Boolean(selected)}
        onOpenChange={(open) => {
          if (!open && !mutation.isPending) setSelected(null);
        }}
        title="Sign out this device?"
        description={
          selected
            ? `This will end the session for ${describeDevice(selected)}. That device will need to sign in again.`
            : ""
        }
        confirmLabel="Sign out device"
        pending={mutation.isPending}
        destructive
        onConfirm={() => {
          if (selected) mutation.mutate(selected.id);
        }}
      />
    </>
  );
}

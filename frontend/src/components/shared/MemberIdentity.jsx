import { useDeferredValue, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import { apiClient } from "@/lib/api/apiClient.js";
import { useCurrentOrganizationMembership } from "@/features/memberships/hooks/useCurrentOrganizationMembership.js";
import { Button } from "@/components/ui/Button.jsx";

const idOf = (value) =>
  typeof value === "string" ? value : value?.id || value?._id;
const nameOf = (value) =>
  typeof value === "object" && value
    ? value.name || [value.firstName, value.lastName].filter(Boolean).join(" ")
    : "";

export function MemberIdentity({
  member,
  fallback = "Member name unavailable",
  link = true
}) {
  const { organizationId, role } = useCurrentOrganizationMembership();
  const id = idOf(member),
    supplied = nameOf(member);
  const query = useQuery({
    queryKey: ["member-identity", organizationId, id],
    enabled: Boolean(!supplied && id && organizationId && role === "admin"),
    queryFn: async () =>
      (
        await apiClient.get(`/memberships/members/${id}/identity`, {
          organizationId
        })
      ).data.data,
    staleTime: 300000,
    retry: false
  });
  const label = supplied || query.data?.name || fallback;
  return role === "admin" && id && link ? (
    <Link
      to={`/workspace/members/${id}`}
      className="text-primary hover:underline"
    >
      {label}
    </Link>
  ) : (
    <span>{label}</span>
  );
}

export function OrganizationMemberPicker({
  value,
  onChange,
  role = "trainee",
  placeholder = "Select a member",
  required = false,
  disabled = false,
  id,
  className
}) {
  const { organizationId } = useCurrentOrganizationMembership();
  const [search, setSearch] = useState(""),
    [page, setPage] = useState(1);
  const term = useDeferredValue(search);
  const query = useQuery({
    queryKey: ["member-picker", organizationId, role, term, page],
    enabled: Boolean(organizationId),
    queryFn: async () => {
      const response = await apiClient.get("/memberships/members", {
        organizationId,
        params: {
          status: "approved",
          role,
          page,
          limit: 20,
          ...(term.trim() ? { search: term.trim() } : {})
        }
      });
      return {
        items: response.data.data,
        pagination: response.data.meta?.pagination || response.data.meta
      };
    }
  });
  const selected = useQuery({
    queryKey: ["member-identity", organizationId, value],
    enabled: Boolean(value && organizationId),
    queryFn: async () =>
      (
        await apiClient.get(`/memberships/members/${value}/identity`, {
          organizationId
        })
      ).data.data,
    staleTime: 300000,
    retry: false
  });
  const items = query.data?.items || [];
  return (
    <div className="space-y-2">
      <input
        type="search"
        aria-label={`Search ${role}s by name or email`}
        placeholder="Search name or email"
        value={search}
        disabled={disabled}
        maxLength={100}
        onChange={(event) => {
          setSearch(event.target.value);
          setPage(1);
        }}
        className={
          className ||
          "border-input bg-background min-h-10 w-full rounded-md border px-3 text-sm"
        }
      />
      <select
        id={id}
        aria-label={placeholder}
        value={value}
        required={required}
        disabled={disabled || query.isPending}
        onChange={(event) => onChange(event.target.value)}
        className={
          className ||
          "border-input bg-background min-h-10 w-full rounded-md border px-3 text-sm"
        }
      >
        <option value="">
          {query.isPending ? "Loading members…" : placeholder}
        </option>
        {value && !items.some((item) => item.user?.id === value) && (
          <option value={value}>
            {selected.data?.name || "Selected member"}
          </option>
        )}
        {items
          .filter((item) => item.user)
          .map((item) => (
            <option key={item.user.id} value={item.user.id}>
              {nameOf(item.user) || "Name unavailable"} / {item.user.email}
            </option>
          ))}
      </select>
      {query.isError && (
        <p role="alert" className="text-destructive text-xs">
          {query.error.message}
        </p>
      )}
      {query.data?.pagination?.totalPages > 1 && (
        <div className="flex items-center justify-between gap-2 text-xs">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={page <= 1 || query.isFetching}
            onClick={() => setPage(page - 1)}
          >
            Previous members
          </Button>
          <span>Page {page}</span>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={
              page >= query.data.pagination.totalPages || query.isFetching
            }
            onClick={() => setPage(page + 1)}
          >
            More members
          </Button>
        </div>
      )}
    </div>
  );
}

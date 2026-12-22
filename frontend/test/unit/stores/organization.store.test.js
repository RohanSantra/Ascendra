import { beforeEach, describe, expect, it } from "vitest";
import { useOrganizationStore } from "@/stores/organization.store.js";

describe("organization context selection", () => {
  beforeEach(() => useOrganizationStore.getState().clearSelectedOrganization());
  it("updates organization identity and details atomically", () => {
    const store = useOrganizationStore.getState();
    for (const id of ["a", "b"]) {
      expect(
        store.selectMembership({
          status: "approved",
          organization: { id, status: "active" }
        })
      ).toBe(true);
      expect(useOrganizationStore.getState()).toMatchObject({
        selectedOrganizationId: id,
        selectedOrganization: { id }
      });
    }
  });
  it.each([
    ["pending", "active"],
    ["rejected", "active"],
    ["approved", "suspended"],
    ["suspended", "active"]
  ])(
    "does not select %s membership in %s organization",
    (status, orgStatus) => {
      expect(
        useOrganizationStore.getState().selectMembership({
          status,
          organization: { id: "a", status: orgStatus }
        })
      ).toBe(false);
      expect(useOrganizationStore.getState().selectedOrganizationId).toBeNull();
    }
  );
});

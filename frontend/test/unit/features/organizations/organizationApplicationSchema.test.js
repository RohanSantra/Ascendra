import { describe, expect, it } from "vitest";
import {
  organizationApplicationResubmissionSchema,
  organizationApplicationSchema
} from "@/features/organizations/schemas/organization.schema.js";

const application = {
  name: "Example Organization",
  slug: "example-organization"
};

const logo = {
  intentId: "123456789012345678901234",
  publicId: "550e8400-e29b-41d4-a716-446655440000",
  resourceType: "image",
  originalName: "logo.png",
  mimeType: "image/png",
  size: 1024
};

describe("organization application schema", () => {
  it("requires a verified logo upload", () => {
    expect(organizationApplicationSchema.safeParse(application).success).toBe(
      false
    );
    expect(
      organizationApplicationSchema.safeParse({ ...application, logo }).success
    ).toBe(true);
  });

  it("rejects unsupported or oversized logo metadata", () => {
    expect(
      organizationApplicationSchema.safeParse({
        ...application,
        logo: { ...logo, mimeType: "image/gif" }
      }).success
    ).toBe(false);
    expect(
      organizationApplicationSchema.safeParse({
        ...application,
        logo: { ...logo, size: 5 * 1024 * 1024 + 1 }
      }).success
    ).toBe(false);
  });

  it("allows rejected applications to change details without accepting a replacement logo", () => {
    expect(
      organizationApplicationResubmissionSchema.safeParse(application).success
    ).toBe(true);
    expect(
      organizationApplicationResubmissionSchema.safeParse({
        ...application,
        logo
      }).success
    ).toBe(false);
  });
});

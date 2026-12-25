import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor
} from "@testing-library/react";
import { OrganizationLogoUpload } from "@/features/organizations/components/OrganizationLogoUpload.jsx";
import { uploadOrganizationLogo } from "@/features/organizations/api/organizationLogo.api.js";

vi.mock("@/features/organizations/api/organizationLogo.api.js", () => ({
  uploadOrganizationLogo: vi.fn()
}));

const uploadedLogo = (name) => ({
  intentId: "123456789012345678901234",
  publicId: "550e8400-e29b-41d4-a716-446655440000",
  resourceType: "image",
  originalName: name,
  mimeType: "image/png",
  size: 1024
});

beforeEach(() => {
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:logo-preview");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  uploadOrganizationLogo.mockReset();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("organization logo upload", () => {
  it("validates image type and size before contacting storage", () => {
    render(<OrganizationLogoUpload onLogoChange={vi.fn()} />);

    fireEvent.change(screen.getByLabelText(/Organization logo/), {
      target: {
        files: [new File(["not an image"], "logo.gif", { type: "image/gif" })]
      }
    });

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Choose a JPEG, PNG, or WebP image."
    );
    expect(uploadOrganizationLogo).not.toHaveBeenCalled();
  });

  it("previews an uploaded logo and lets applicants replace it", async () => {
    const onLogoChange = vi.fn();
    uploadOrganizationLogo
      .mockResolvedValueOnce(uploadedLogo("first.png"))
      .mockResolvedValueOnce(uploadedLogo("replacement.png"));
    render(<OrganizationLogoUpload onLogoChange={onLogoChange} />);

    const input = screen.getByLabelText(/Organization logo/);
    fireEvent.change(input, {
      target: {
        files: [new File(["first"], "first.png", { type: "image/png" })]
      }
    });

    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(
        "Logo uploaded and ready"
      )
    );
    expect(screen.getByAltText("Organization logo preview")).toHaveAttribute(
      "src",
      "blob:logo-preview"
    );
    expect(onLogoChange).toHaveBeenLastCalledWith(uploadedLogo("first.png"));

    fireEvent.change(input, {
      target: {
        files: [
          new File(["replacement"], "replacement.png", { type: "image/png" })
        ]
      }
    });

    await waitFor(() =>
      expect(onLogoChange).toHaveBeenLastCalledWith(
        uploadedLogo("replacement.png")
      )
    );
    expect(uploadOrganizationLogo).toHaveBeenCalledTimes(2);
  });
});

import { apiClient } from "@/lib/api/apiClient.js";
import {
  professionalDetailsSchema,
  trainerAvailabilitySchema,
  trainerProfileResponseSchema
} from "@/features/trainerProfiles/schemas/trainerProfile.schema.js";

function readTrainerProfile(response, message) {
  const result = trainerProfileResponseSchema.safeParse(
    response.data?.data?.trainerProfile
  );

  if (!result.success) {
    throw new Error(message);
  }

  return result.data;
}

/**
 * Retrieves the authenticated trainer's profile in the selected
 * organization. The backend verifies the trainer membership.
 */
export async function getMyTrainerProfile(organizationId) {
  const response = await apiClient.get("/trainer-profiles/me", {
    organizationId
  });

  return readTrainerProfile(
    response,
    "The trainer profile response was invalid."
  );
}

/**
 * Updates only the professional fields permitted by the backend.
 */
export async function updateMyProfessionalDetails({
  organizationId,
  ...professionalDetails
}) {
  const request = professionalDetailsSchema.parse(professionalDetails);
  const response = await apiClient.patch(
    "/trainer-profiles/me/professional-details",
    request,
    { organizationId }
  );

  return readTrainerProfile(
    response,
    "The updated trainer profile response was invalid."
  );
}

/**
 * Updates trainer availability preferences.
 *
 * Active training counts are managed by the backend and are never
 * accepted from the client.
 */
export async function updateMyTrainerAvailability({
  organizationId,
  ...availability
}) {
  const request = trainerAvailabilitySchema.parse(availability);
  const response = await apiClient.patch(
    "/trainer-profiles/me/availability",
    request,
    { organizationId }
  );

  return readTrainerProfile(
    response,
    "The updated trainer profile response was invalid."
  );
}

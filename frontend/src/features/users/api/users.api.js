import { apiClient } from "@/lib/api/apiClient.js";

/**
 * Retrieves the authenticated user's safe public profile.
 * The backend exposes this operation at GET /auth/me.
 */
export async function getCurrentUserProfile() {
  const response = await apiClient.get("/auth/me");
  const user = response?.data?.data?.user;

  if (!user?.id || !user?.email) {
    throw new Error("The server returned an invalid user profile.");
  }

  return user;
}

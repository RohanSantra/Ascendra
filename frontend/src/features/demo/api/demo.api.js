import { apiClient } from "@/lib/api/apiClient.js";

export const demoQueryKeys = {
  all: ["demo"],
  configuration: ["demo", "configuration"],
  accounts: (filters) => ["demo", "accounts", filters],
  recommended: ["demo", "recommended"]
};

function unwrap(response) {
  return response?.data?.data ?? null;
}

export async function getDemoConfiguration() {
  return unwrap(await apiClient.get("/demo/config"));
}

export async function getDemoAccounts(params = {}) {
  return unwrap(await apiClient.get("/demo/accounts", { params }));
}

export async function getRecommendedDemoAccounts() {
  return unwrap(await apiClient.get("/demo/recommended"));
}

export async function startDemoSession(accountId) {
  const session = unwrap(await apiClient.post("/demo/login", { accountId }));
  if (!session?.user || !session?.accessToken || !session.user.isDemoSession) {
    throw new Error("The server returned an invalid demo session.");
  }
  return session;
}

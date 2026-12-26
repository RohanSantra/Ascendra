import {
  envelope,
  organization,
  organizationId,
  user,
  userId
} from "./auth.fixture.js";

const date = "2026-11-26T10:00:00.000Z";
export function membership({
  role = "trainee",
  status = "pending",
  orgStatus = "active",
  ...overrides
} = {}) {
  return {
    id: "dddddddddddddddddddddddd",
    role,
    status,
    joinedAt: status === "approved" ? date : null,
    requestedAt: date,
    rejectionReason: null,
    endedAt: null,
    endedBy: null,
    endReason: null,
    organization: { ...organization, status: orgStatus },
    ...overrides
  };
}

/** Stateful DTO fixtures only: no database, email or media-provider requests leave these tests. */
export async function mockAccountJourney(page, overrides = {}) {
  const state = {
    authenticated: false,
    memberships: [],
    documents: [],
    applicationDocuments: [],
    loginFailures: 0,
    membershipFailures: 0,
    confirmFailures: 0,
    requests: [],
    ...overrides
  };
  await page.route("https://api.cloudinary.com/**", (route) =>
    route.fulfill({
      json: {
        public_id: "test-private-document",
        resource_type: "raw",
        bytes: 18,
        secure_url: "https://example.invalid/private.pdf"
      },
      headers: { "access-control-allow-origin": "*" }
    })
  );
  await page.route(/\/api\/v\d+\//, async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace(/^.*\/api\/v\d+/, "");
    const method = request.method();
    const body = method === "GET" ? null : request.postDataJSON();
    state.requests.push({
      path,
      method,
      body,
      organizationId: request.headers()["x-organization-id"]
    });
    const ok = (data, meta = null) =>
      route.fulfill({ json: envelope(data, meta) });
    const failure = (message, status = 503) =>
      route.fulfill({
        status,
        json: { success: false, statusCode: status, message, data: null }
      });
    if (path === "/auth/refresh")
      return state.authenticated
        ? ok({ user, accessToken: "test-session" })
        : failure("No active session", 401);
    if (path === "/auth/register")
      return ok({
        challengeId: "a".repeat(64),
        email: body.email,
        expiresAt: new Date(Date.now() + 10 * 60_000).toISOString(),
        resendAllowedAt: new Date(Date.now() + 60_000).toISOString()
      });
    if (path === "/auth/register/verify") {
      if (state.loginFailures-- > 0)
        return failure("Account verification is temporarily unavailable");
      state.authenticated = true;
      return ok({ user, accessToken: "test-session" });
    }
    if (path === "/auth/register/resend") return ok({ sent: true });
    if (path === "/auth/login") {
      if (state.loginFailures-- > 0)
        return failure("Sign-in is temporarily unavailable");
      state.authenticated = true;
      return ok({ user, accessToken: "test-session" });
    }
    if (path === "/auth/forgot-password" || path === "/auth/reset-password")
      return ok(null);
    if (path === "/memberships/me") {
      if (state.membershipFailures-- > 0)
        return failure("Membership status is temporarily unavailable");
      return ok({ memberships: state.memberships });
    }
    if (path === "/organizations" && method === "GET")
      return ok([{ ...organization, createdAt: date }], {
        page: 1,
        limit: 12,
        total: 1,
        totalPages: 1
      });
    if (path === "/users/me/professional-profile/documents" && method === "GET")
      return ok({ documents: state.documents });
    if (path === "/users/me/professional-profile")
      return ok({
        revision: 1,
        headline: "",
        bio: "",
        skills: [],
        experience: [],
        qualifications: [],
        interests: []
      });
    if (path.endsWith("/upload/initiate"))
      return ok({
        cloudName: "test-only",
        resourceType: "raw",
        signature: "test-signature",
        publicId: "test-private-document",
        assetFolder: "test",
        timestamp: 1,
        apiKey: "test-only",
        deliveryType: "authenticated"
      });
    if (path.endsWith("/upload/confirm")) {
      if (state.confirmFailures-- > 0)
        return failure("Document confirmation interrupted");
      const document = {
        id: String(state.documents.length + 1).repeat(24),
        ...body,
        uploadedAt: date
      };
      if (path.startsWith("/users/")) state.documents.push(document);
      else state.applicationDocuments.push(document);
      return ok({ document });
    }
    if (
      path.endsWith("/documents") &&
      path.startsWith("/organizations/applications/")
    )
      return ok(state.applicationDocuments);
    if (path === "/memberships/request") {
      const record = membership({ role: body.role });
      state.memberships.push(record);
      return ok({
        membership: {
          id: record.id,
          orgId: organizationId,
          userId,
          role: body.role,
          status: "pending",
          joinedAt: null,
          approvedBy: null,
          approvedAt: null,
          rejectedBy: null,
          rejectedAt: null,
          rejectionReason: null,
          suspendedBy: null,
          suspendedAt: null,
          endedBy: null,
          endedAt: null,
          endReason: null,
          createdAt: date,
          updatedAt: date
        }
      });
    }
    if (path === "/organizations/applications" && method === "POST") {
      const org = {
        id: organizationId,
        name: body.name,
        slug: body.slug,
        logo: {
          url: `https://res.cloudinary.com/test-only/image/upload/${body.logo.publicId}`,
          originalName: body.logo.originalName,
          mimeType: body.logo.mimeType,
          size: body.logo.size,
          uploadedAt: date
        },
        status: "pending",
        createdAt: date
      };
      state.memberships.push(
        membership({
          role: "admin",
          orgStatus: "pending",
          organization: {
            id: org.id,
            name: org.name,
            slug: org.slug,
            status: "pending",
            description: body.description || null
          }
        })
      );
      return ok({
        organization: org,
        membership: {
          id: "dddddddddddddddddddddddd",
          role: "admin",
          status: "pending"
        }
      });
    }
    if (path === "/trainer-profiles/me")
      return ok({
        trainerProfile: {
          id: "ffffffffffffffffffffffff",
          orgId: organizationId,
          userId,
          professionalDetails: {},
          approval: {
            status: "pending",
            reviewedAt: null,
            rejectionReason: null,
            suspendedAt: null,
            suspensionReason: null
          },
          competencySummary: [],
          skills: [],
          evidenceStats: {
            total: 0,
            verified: 0,
            verifiedRatio: 0,
            latestEvidenceAt: null
          },
          experience: { industryYears: 0, teachingYears: 0 },
          availability: {
            status: "available",
            activeTrainings: 0,
            maxConcurrentTrainings: 1
          },
          completion: { percentage: 0, profileCompletedAt: null },
          competencyRecomputedAt: null,
          createdAt: date,
          updatedAt: date
        }
      });
    return route.fallback();
  });
  return state;
}

export async function signIn(page) {
  await page.getByLabel("Email address").fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill("test-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

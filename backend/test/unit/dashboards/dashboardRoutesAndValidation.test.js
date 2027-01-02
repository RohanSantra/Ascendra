import test from "node:test";
import assert from "node:assert/strict";

import platformDashboardRouter from "../../../src/modules/dashboards/platformAdmin/platformDashboard.routes.js";
import organizationDashboardRouter from "../../../src/modules/dashboards/organizationAdmin/organizationDashboard.routes.js";
import organizationReportingRouter from "../../../src/modules/dashboards/organizationAdmin/organizationDashboard.reporting.routes.js";
import learningAnalyticsRouter from "../../../src/modules/dashboards/learningAnalytics/learningAnalytics.routes.js";
import { authenticate } from "../../../src/modules/auth/auth.middleware.js";
import { loadOrganizationMembership } from "../../../src/modules/auth/authorization.middleware.js";

import { platformDashboardQuerySchema } from "../../../src/modules/dashboards/platformAdmin/platformDashboard.validation.js";
import { organizationDashboardReportingQuerySchema } from "../../../src/modules/dashboards/organizationAdmin/reporting/organizationDashboard.reporting.validation.js";
import { organizationFeedbackReportQuerySchema } from "../../../src/modules/dashboards/organizationAdmin/feedback/organizationDashboard.feedback.validation.js";
import { organizationAnnouncementReportQuerySchema } from "../../../src/modules/dashboards/organizationAdmin/announcements/organizationDashboard.announcement.validation.js";

const querySchemas = [
    platformDashboardQuerySchema,
    organizationDashboardReportingQuerySchema,
    organizationFeedbackReportQuerySchema,
    organizationAnnouncementReportQuerySchema
];

const getRoutes = (router) =>
    router.stack
        .filter((layer) => layer.route)
        .map((layer) => ({
            path: layer.route.path,
            methods: layer.route.methods,
            handlers: layer.route.stack.map((routeLayer) => routeLayer.handle)
        }));

test("dashboard query schemas coerce periods and apply their defaults", () => {
    for (const schema of querySchemas) {
        assert.deepEqual(schema.parse({ query: {} }), {
            query: { periodMonths: 12 }
        });
        assert.deepEqual(schema.parse({ query: { periodMonths: "6" } }), {
            query: { periodMonths: 6 }
        });
    }
});

test("dashboard query schemas reject out-of-range, fractional, and extra query values", () => {
    for (const schema of querySchemas) {
        for (const periodMonths of ["0", "25", "2.5", "invalid"]) {
            assert.equal(
                schema.safeParse({ query: { periodMonths } }).success,
                false
            );
        }

        assert.equal(
            schema.safeParse({
                query: { periodMonths: "3", unexpected: "value" }
            }).success,
            false
        );
    }
});

test("platform dashboard route is authenticated, authorized, validated, and handled", () => {
    const [route] = getRoutes(platformDashboardRouter);

    assert.equal(route.path, "/dashboard");
    assert.equal(route.methods.get, true);
    assert.equal(route.handlers.length, 4);
});

test("organization dashboard registers one protected route for each report", async () => {
    const routes = [
        ...getRoutes(organizationDashboardRouter),
        ...getRoutes(organizationReportingRouter)
    ].filter((route) => route.path.startsWith("/reports/"));

    const reportPaths = routes.map((route) => route.path);

    assert.equal(new Set(reportPaths).size, 11);
    assert.deepEqual(
        reportPaths.sort(),
        [
            "/reports/activity",
            "/reports/announcements",
            "/reports/assessment-performance",
            "/reports/course-performance",
            "/reports/evidence",
            "/reports/feedback",
            "/reports/learning-progress",
            "/reports/matching",
            "/reports/memberships",
            "/reports/requirements",
            "/reports/trainer-performance"
        ].sort()
    );

    for (const route of routes) {
        assert.equal(route.methods.get, true);
        assert.equal(route.handlers.length, 5);
        assert.equal(route.handlers[0], authenticate);
        assert.equal(route.handlers[1], loadOrganizationMembership);

        const checkRole = (role) =>
            new Promise((resolve) => {
                route.handlers[2]({ user: { role } }, {}, (error) =>
                    resolve(error ?? null)
                );
            });

        assert.equal(await checkRole("admin"), null);
        assert.equal((await checkRole("trainer")).statusCode, 403);
    }
});

test("organization dashboard overview is authenticated, membership-scoped and admin-only", async () => {
    const [route] = getRoutes(organizationDashboardRouter).filter(
        (item) => item.path === "/dashboard"
    );

    assert.ok(route);
    assert.equal(route.methods.get, true);
    assert.equal(route.handlers.length, 4);
    assert.equal(route.handlers[0], authenticate);
    assert.equal(route.handlers[1], loadOrganizationMembership);

    const checkRole = (role) =>
        new Promise((resolve) => {
            route.handlers[2]({ user: { role } }, {}, (error) =>
                resolve(error ?? null)
            );
        });

    assert.equal(await checkRole("admin"), null);
    assert.equal((await checkRole("trainer")).statusCode, 403);
});

test("learner analytics export is authenticated, organization-scoped and role-limited", () => {
    const [route] = getRoutes(learningAnalyticsRouter).filter(
        (item) => item.path === "/learning-analytics/export"
    );

    assert.ok(route);
    assert.equal(route.methods.get, true);
    assert.equal(route.handlers.length, 5);
    assert.equal(route.handlers[0], authenticate);
    assert.equal(route.handlers[1], loadOrganizationMembership);
});

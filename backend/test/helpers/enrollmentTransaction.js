import mongoose from "mongoose";
import User from "../../src/modules/auth/user.model.js";
import Course from "../../src/modules/courses/course.model.js";

/** Unit-only transaction collaborators; real concurrency is covered by HTTP integration tests. */
export function mockEnrollmentTransaction(t, course) {
    const session = { withTransaction: async (callback) => callback(), endSession: async () => {}, inTransaction: () => true };
    t.mock.method(mongoose, "startSession", async () => session);
    t.mock.method(User, "findOneAndUpdate", () => ({ select() { return this; }, lean: async () => ({ status: "active", platformRole: "user" }) }));
    const courseWrite = t.mock.method(Course, "findOneAndUpdate", () => ({ lean: async () => course }));
    return { session, courseWrite };
}

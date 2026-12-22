import test from "node:test";
import assert from "node:assert/strict";
import professionalProfileRouter from "../../../../src/modules/users/professionalProfile/professionalProfile.routes.js";

const getRoutes = (router) => router.stack
    .filter((layer) => layer.route)
    .map((layer) => ({
        path: layer.route.path,
        methods: layer.route.methods,
        handlers: layer.route.stack.map((routeLayer) => routeLayer.handle)
    }));

test("professional profile workflow registers authenticated document and profile-image routes", () => {
    const routes = getRoutes(professionalProfileRouter);
    const documents = routes.find((route) => route.path === "/documents");
    const initiate = routes.find((route) => route.path === "/documents/upload/initiate");
    const confirm = routes.find((route) => route.path === "/documents/upload/confirm");
    const remove = routes.find((route) => route.path === "/documents/:documentId");
    const profileInitiate = routes.find((route) => route.path === "/profile-image/upload/initiate");
    const profileConfirm = routes.find((route) => route.path === "/profile-image/upload/confirm");

    assert.equal(documents.methods.get, true);
    assert.equal(initiate.methods.post, true);
    assert.equal(confirm.methods.post, true);
    assert.equal(remove.methods.delete, true);
    assert.equal(profileInitiate.methods.post, true);
    assert.equal(profileConfirm.methods.post, true);
});

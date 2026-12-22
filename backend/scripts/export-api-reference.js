/**
 * @file export-api-reference.js
 * @description Exports registered API routes and model metadata without connecting to MongoDB.
 * Run from backend: npm run docs:inventory. Environment validation still applies.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import mongoose from "mongoose";

const backend = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const registry =
    process.env.API_INVENTORY_REGISTRY ||
    new URL("../src/routes/index.js", import.meta.url).href;
const originalUse = express.Router.prototype.use;
const originalRoute = express.Router.prototype.route;

// Express hides mount paths inside matchers; retain them while routers compose.
express.Router.prototype.use = function (...args) {
    const offset = this.stack.length;
    const result = originalUse.apply(this, args);
    const mount = typeof args[0] === "string" ? args[0] : "/";
    for (const layer of this.stack.slice(offset)) layer.inventoryMount = mount;
    return result;
};
express.Router.prototype.route = function (...args) {
    const result = originalRoute.apply(this, args);
    const caller = new Error().stack
        .split("\n")
        .find(
            (line) =>
                line.includes("/src/modules/") ||
                line.includes("\\src\\modules\\")
        );
    const match = caller?.match(/(file:\/\/\/[^)]+\.js):\d+:\d+/);
    result.inventorySource = match
        ? path.relative(backend, fileURLToPath(match[1])).replaceAll("\\", "/")
        : null;
    return result;
};

let router;
try {
    router = (await import(registry)).default;
} finally {
    express.Router.prototype.use = originalUse;
    express.Router.prototype.route = originalRoute;
}

const routes = [];
function collect(current, prefix, inherited = []) {
    const common = [...inherited];
    for (const layer of current.stack) {
        if (layer.route) {
            for (const routePath of [layer.route.path].flat()) {
                for (const method of Object.keys(layer.route.methods).filter(
                    (key) => layer.route.methods[key]
                )) {
                    routes.push({
                        method: method.toUpperCase(),
                        path: `${prefix}/${routePath}`
                            .replace(/\/+/g, "/")
                            .replace(/\/$/, ""),
                        source: layer.route.inventorySource,
                        middleware: [
                            ...common,
                            ...layer.route.stack.map(
                                (item) => item.handle.name || "anonymous"
                            )
                        ]
                    });
                }
            }
        } else if (layer.handle.stack) {
            collect(
                layer.handle,
                `${prefix}/${layer.inventoryMount || ""}`.replace(/\/+/g, "/"),
                common
            );
        } else {
            common.push(layer.handle.name || "anonymous");
        }
    }
}
collect(router, "/api/v1");
routes.sort(
    (a, b) => a.path.localeCompare(b.path) || a.method.localeCompare(b.method)
);
const models = mongoose
    .modelNames()
    .sort()
    .map((name) => {
        const model = mongoose.model(name);
        return {
            name,
            collection: model.collection.name,
            fields: Object.keys(model.schema.paths).sort(),
            indexes: model.schema.indexes()
        };
    });
const output = path.resolve(
    backend,
    process.argv[2] || "docs/api-inventory.json"
);
fs.mkdirSync(path.dirname(output), { recursive: true });
fs.writeFileSync(output, `${JSON.stringify({ routes, models }, null, 2)}\n`);
console.log(
    `Exported ${routes.length} API operations and ${models.length} registered models to ${path.relative(backend, output)}.`
);

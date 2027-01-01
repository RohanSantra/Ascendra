import test from "node:test";
import assert from "node:assert/strict";

const { validateAssetManifest } =
    await import("../../../scripts/generate-demo-asset-manifest.js");

test("demo asset manifest validates the canonical shared asset library", async () => {
    const manifest = await validateAssetManifest();
    assert.equal(manifest.assetCount, 100);
    assert.equal(manifest.assets.length, 100);
    assert.ok(
        manifest.assets.every(
            (asset) =>
                asset.storageClassification === "shared-synthetic-demo" &&
                asset.accessClassification === "authenticated"
        )
    );
});

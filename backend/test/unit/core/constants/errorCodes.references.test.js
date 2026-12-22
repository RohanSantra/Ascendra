import test from "node:test";
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ERROR_CODES from "../../../../src/core/constants/errorCodes.js";

test("backend sources never reference an undefined application error constant", async () => {
    const root = fileURLToPath(new URL("../../../../src/", import.meta.url));
    const missing = [];
    async function inspect(folder) {
        for (const item of await readdir(folder, { withFileTypes: true })) {
            const file = path.join(folder, item.name);
            if (item.isDirectory()) await inspect(file);
            else if (file.endsWith(".js")) {
                const source = await readFile(file, "utf8");
                for (const match of source.matchAll(/\bERROR_CODES\.(\w+)/g))
                    if (!(match[1] in ERROR_CODES))
                        missing.push(`${path.relative(root, file)}: ${match[1]}`);
            }
        }
    }
    await inspect(root);
    assert.deepEqual(missing, []);
});

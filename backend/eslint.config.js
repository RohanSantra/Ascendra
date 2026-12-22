import js from "@eslint/js";
import globals from "globals";

// Keep feature folders readable by enforcing the same layer boundaries in CI.
const moduleStructure = {
    meta: {
        type: "problem",
        schema: [],
        messages: {
            header: "Module files need a JSDoc header with @file, the current @module path and @description.",
            publicDoc:
                "Document the public declaration's purpose and contract with JSDoc.",
            schema: "Define Mongoose schemas in .model.js or .schema.js files.",
            boundary:
                "Move {{dependency}} into the appropriate controller, service, model or validation layer."
        }
    },
    create(context) {
        const filename = context.filename.replaceAll("\\", "/");
        const modulePath = filename.split("/src/modules/")[1];
        const role = filename.split(".").at(-2);
        return {
            Program(node) {
                const first = context.sourceCode.getAllComments()[0];
                const text = first?.value ?? "";
                if (
                    !text.includes("@file ") ||
                    !text.includes(`@module ${modulePath}`) ||
                    !/@description(?:\s|$)/.test(text)
                ) {
                    context.report({ node, messageId: "header" });
                }
            },
            ExportNamedDeclaration(node) {
                if (!node.declaration) return;
                const comment = context.sourceCode
                    .getCommentsBefore(node)
                    .at(-1);
                if (
                    comment?.type !== "Block" ||
                    !comment.value.startsWith("*")
                ) {
                    context.report({ node, messageId: "publicDoc" });
                }
            },
            NewExpression(node) {
                const name =
                    node.callee.type === "Identifier"
                        ? node.callee.name
                        : node.callee.property?.name;
                if (name === "Schema" && !["model", "schema"].includes(role)) {
                    context.report({ node, messageId: "schema" });
                }
            },
            ImportDeclaration(node) {
                const dependency = node.source.value;
                const forbidden =
                    role === "routes"
                        ? /\.(controller|middleware|authorization|validation)\.js$/.test(
                              dependency
                          ) === false &&
                          /\.(service|repository|model)\.js$/.test(dependency)
                        : role === "controller" &&
                          /\.(model|repository)\.js$/.test(dependency);
                if (
                    forbidden ||
                    (["routes", "controller"].includes(role) &&
                        ["mongoose", "zod"].includes(dependency))
                ) {
                    context.report({
                        node,
                        messageId: "boundary",
                        data: { dependency }
                    });
                }
            }
        };
    }
};

/**
 * ESLint configuration for the JavaScript ESM backend.
 */
export default [
    {
        ignores: ["node_modules/**", "coverage/**"]
    },

    js.configs.recommended,

    {
        files: ["**/*.js"],

        languageOptions: {
            ecmaVersion: "latest",
            sourceType: "module",
            globals: {
                ...globals.node
            }
        },

        rules: {
            "no-unused-vars": [
                "error",
                {
                    argsIgnorePattern: "^_",
                    varsIgnorePattern: "^_",
                    caughtErrorsIgnorePattern: "^_"
                }
            ],

            // Replace with a centralized logger if one is introduced.
            "no-console": "off"
        }
    },
    {
        files: ["src/modules/**/*.js"],
        plugins: {
            architecture: { rules: { "module-structure": moduleStructure } }
        },
        rules: { "architecture/module-structure": "error" }
    }
];

import { globSync, readFileSync } from "node:fs";
import { posix } from "node:path";
import { parse } from "@babel/parser";
import { type Node, traverseFast } from "@babel/types";
import { describe, expect, it } from "vitest";

const SOURCE_FILES = "src/**/*.{ts,tsx,js,jsx,mjs,cjs,mts,cts}";
const GENERATED_ROUTE_TREE = "src/routeTree.gen.ts";
const SOURCE_ALIAS = "@/";
const FEATURE_PATH = /^src\/features\/([^/]+)(?:\/([^/]+))?/;
const DEEP_RELATIVE_IMPORT = /^(?:\.\.\/){2}/;
const INNER_LAYERS = new Set(["domain", "application"]);
const TEST_FILE = /\.(?:test|spec)\.[^.]+$/;
const UI_PATH =
  /(?:\/presentation(?:\/|$)|^src\/(?:routes|styles|shared\/ui)(?:\/|$)|\.(?:jsx|tsx|css)(?:\?|$))/;

function importedSource(node: Node) {
  switch (node.type) {
    case "ImportDeclaration":
    case "ExportNamedDeclaration":
    case "ExportAllDeclaration":
    case "ImportExpression":
    case "TSImportType":
      return node.source;
    case "TSExternalModuleReference":
      return node.expression;
    case "CallExpression":
      if (node.callee.type === "Identifier" && node.callee.name === "require") {
        return node.arguments[0];
      }
      return undefined;
    default:
      return undefined;
  }
}

function resolveLocalImport(params: { file: string; specifier: string }) {
  const { file, specifier } = params;
  if (specifier.startsWith(SOURCE_ALIAS)) {
    return posix.normalize(
      posix.join("src", specifier.slice(SOURCE_ALIAS.length)),
    );
  }
  if (specifier.startsWith(".")) {
    return posix.resolve("/", posix.dirname(file), specifier).slice(1);
  }
  return null;
}

function isAllowedExternalImport(params: { file: string; specifier: string }) {
  const { file, specifier } = params;
  const [packageName] = specifier.split("/");
  return (
    packageName === "zod" ||
    (packageName === "vitest" && TEST_FILE.test(file)) ||
    (specifier.startsWith("node:") && packageName !== "node:sqlite")
  );
}

function checkImport(params: { file: string; specifier: string }) {
  const { file, specifier } = params;
  if (DEEP_RELATIVE_IMPORT.test(specifier)) {
    return "imports from two or more directories above";
  }

  const source = FEATURE_PATH.exec(file);
  const localImport = resolveLocalImport(params);
  const target = localImport ? FEATURE_PATH.exec(localImport) : null;
  if (source && target && source[1] !== target[1]) {
    return "imports another feature";
  }

  if (source?.[2] && INNER_LAYERS.has(source[2])) {
    if (localImport && UI_PATH.test(localImport)) {
      return "imports UI into an inner layer";
    }
    if (!localImport && !isAllowedExternalImport(params)) {
      return "imports an external package into an inner layer";
    }
  }

  return null;
}

function findViolations(params: { file: string; source: string }) {
  const { file, source } = params;
  const ast = parse(source, {
    sourceType: "unambiguous",
    plugins: file.endsWith("x") ? ["typescript", "jsx"] : ["typescript"],
  });
  const violations: string[] = [];

  traverseFast(ast, (node) => {
    const imported = importedSource(node);
    if (imported?.type !== "StringLiteral") {
      return;
    }
    const reason = checkImport({ file, specifier: imported.value });
    if (reason) {
      violations.push(
        `${file}:${node.loc?.start.line} ${reason}: ${imported.value}`,
      );
    }
  });

  return violations;
}

describe("source architecture", () => {
  it("keeps source imports within their architectural boundaries", () => {
    const violations: string[] = [];
    for (const file of globSync(SOURCE_FILES, {
      exclude: [GENERATED_ROUTE_TREE],
    }).sort()) {
      violations.push(
        ...findViolations({ file, source: readFileSync(file, "utf8") }),
      );
    }
    expect(violations).toEqual([]);
  });

  it.each([
    [
      "src/features/relay/domain/event.ts",
      'import type { Rule } from "@/features/rules";',
      "another feature",
    ],
    [
      "src/routes/api/health.ts",
      'import "../../shared/config";',
      "directories above",
    ],
    [
      "src/features/relay/domain/event.ts",
      'import { createServerFn } from "@tanstack/react-start";',
      "external package",
    ],
    [
      "src/features/relay/application/send.ts",
      'export { db } from "drizzle-orm/sqlite-core";',
      "external package",
    ],
    [
      "src/features/relay/application/send.ts",
      'const ui = import("@/shared/ui/theme/theme");',
      "imports UI",
    ],
    [
      "src/features/relay/domain/event.ts",
      'type Element = import("react").ReactElement;',
      "external package",
    ],
    [
      "src/features/relay/domain/event.cjs",
      'const db = require("better-sqlite3");',
      "external package",
    ],
    [
      "src/features/relay/domain/event.ts",
      'import { DatabaseSync } from "node:sqlite";',
      "external package",
    ],
  ])("detects prohibited imports in %s", (file, source, reason) => {
    expect(findViolations({ file, source })).toEqual([
      expect.stringContaining(reason),
    ]);
  });

  it("allows same-feature and shared domain code and ignores comments", () => {
    const file = "src/features/relay/application/send.ts";
    const source = [
      'import { z } from "zod";',
      'import type { Event } from "../domain/event";',
      'import type { Clock } from "@/shared/time/clock";',
      '// import { db } from "drizzle-orm";',
    ].join("\n");

    expect(findViolations({ file, source })).toEqual([]);
  });
});

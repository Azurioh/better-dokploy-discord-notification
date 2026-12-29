import { globSync, readFileSync } from "node:fs";
import { parse } from "@babel/parser";
import { type Node, traverseFast } from "@babel/types";
import { expect, it } from "vitest";

const SOURCE_FILES = "src/**/*.{ts,tsx,js,jsx,mts,cts,mjs,cjs}";
const EXEMPT = new Set(["logIn", "readTheme"]);

function checkChain(initializer: Node | null | undefined) {
  let node = initializer;
  let guarded = false;
  while (node?.type === "CallExpression") {
    const { callee } = node;
    if (callee.type === "Identifier" && callee.name === "createServerFn") {
      return { factory: node, guarded };
    }
    if (callee.type !== "MemberExpression") {
      return undefined;
    }
    if (
      callee.property.type === "Identifier" &&
      callee.property.name === "middleware"
    ) {
      const [middleware] = node.arguments;
      if (middleware?.type === "ArrayExpression") {
        guarded ||= middleware.elements.some(
          (entry) =>
            entry?.type === "Identifier" && entry.name === "requireSession",
        );
      }
    }
    node = callee.object;
  }
  return undefined;
}

it("requires a session on every server function except login and theme reading", () => {
  const violations: string[] = [];
  const exemptions = new Set<string>();
  for (const file of globSync(SOURCE_FILES, {
    exclude: ["src/routeTree.gen.ts", "**/*.test.*"],
  })) {
    const ast = parse(readFileSync(file, "utf8"), {
      sourceType: "unambiguous",
      plugins: file.endsWith("x") ? ["typescript", "jsx"] : ["typescript"],
    });
    const covered = new Set<Node>();
    const factories: Node[] = [];
    traverseFast(ast, (node) => {
      if (
        node.type === "CallExpression" &&
        node.callee.type === "Identifier" &&
        node.callee.name === "createServerFn"
      ) {
        factories.push(node);
      }
      if (node.type === "VariableDeclarator" && node.id.type === "Identifier") {
        const chain = checkChain(node.init);
        if (chain?.guarded) {
          covered.add(chain.factory);
        } else if (
          chain &&
          EXEMPT.has(node.id.name) &&
          !exemptions.has(node.id.name)
        ) {
          exemptions.add(node.id.name);
          covered.add(chain.factory);
        }
      }
    });
    for (const factory of factories) {
      if (!covered.has(factory)) {
        violations.push(`${file}:${factory.loc?.start.line}`);
      }
    }
  }
  expect(violations).toEqual([]);
  expect(exemptions).toEqual(EXEMPT);
});

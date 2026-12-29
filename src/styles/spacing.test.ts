import { globSync, readFileSync } from "node:fs";
import { parse } from "@babel/parser";
import { type Node, traverseFast } from "@babel/types";
import postcss from "postcss";
import { describe, expect, it } from "vitest";

const SPACING_TOKEN = "f(?:1|2|3|5|8|13|21|34|55|89|144)";
const SPACING_UTILITY =
  /^-?(?:[mp](?:[xysetrbl]|bs|be)?|(?:gap|space)(?:-[xy])?)-(.+)$/;
const SPACING_PROPERTY = /^(?:margin|padding|gap|(?:row|column)-gap)(?:-|$)/i;
const CSS_SPACING_VALUE = new RegExp(
  `^(?:0|var\\(--spacing-${SPACING_TOKEN}\\))$`,
);
const UTILITY_SPACING_VALUE = new RegExp(`^(?:0|${SPACING_TOKEN})$`);
const STYLE_SPACING_PROPERTY =
  /^(?:margin|padding|gap|rowGap|columnGap)(?:[A-Z]|$)/;
const UTILITY_VARIANT_SEPARATOR = /:(?![^[\]]*\])/;

function getPropertyName(node: Node) {
  if (node.type === "Identifier") {
    return node.name;
  }
  if (node.type === "StringLiteral") {
    return node.value;
  }
  return "";
}

function isScaleValue(value: string) {
  return value
    .trim()
    .replace(/var\(\s*--spacing-(\w+)\s*\)/g, "var(--spacing-$1)")
    .split(/\s+/)
    .every((part) => CSS_SPACING_VALUE.test(part));
}

function findInvalidUtilities(classes: string) {
  const violations: string[] = [];
  for (const token of classes.split(/\s+/)) {
    const utility = token
      .split(UTILITY_VARIANT_SEPARATOR)
      .at(-1)
      ?.replace(/^!|!$/g, "");
    if (!utility) {
      continue;
    }

    const namedUtility = SPACING_UTILITY.exec(utility);
    if (namedUtility?.[1] && !UTILITY_SPACING_VALUE.test(namedUtility[1])) {
      violations.push(token);
      continue;
    }

    const arbitraryProperty = /^\[([^:]+):(.+)\]$/.exec(utility);
    if (
      arbitraryProperty?.[1] &&
      arbitraryProperty[2] &&
      SPACING_PROPERTY.test(arbitraryProperty[1]) &&
      !isScaleValue(arbitraryProperty[2].replaceAll("_", " "))
    ) {
      violations.push(token);
    }
  }
  return violations;
}

function findCssViolations(params: { file: string; source: string }) {
  const { file, source } = params;
  const css = postcss.parse(source, { from: file });
  const violations: string[] = [];

  css.walkDecls(SPACING_PROPERTY, (declaration) => {
    if (!isScaleValue(declaration.value)) {
      violations.push(
        `${file}:${declaration.source?.start?.line} ${declaration.prop}: ${declaration.value}`,
      );
    }
  });
  css.walkAtRules("apply", (rule) => {
    for (const utility of findInvalidUtilities(rule.params)) {
      violations.push(`${file}:${rule.source?.start?.line} ${utility}`);
    }
  });

  return violations;
}

function findTsxViolations(params: { file: string; source: string }) {
  const { file, source } = params;
  const ast = parse(source, {
    plugins: ["typescript", "jsx"],
    sourceType: "module",
  });
  const violations: string[] = [];

  traverseFast(ast, (node) => {
    if (node.type === "StringLiteral" || node.type === "TemplateElement") {
      const value = node.type === "StringLiteral" ? node.value : node.value.raw;
      for (const utility of findInvalidUtilities(value)) {
        violations.push(`${file}:${node.loc?.start.line} ${utility}`);
      }
    }

    if (node.type === "ObjectProperty" && !node.computed) {
      const property = getPropertyName(node.key);
      if (!STYLE_SPACING_PROPERTY.test(property)) {
        return;
      }

      const value = node.value;
      if (
        (value.type === "NumericLiteral" && value.value !== 0) ||
        (value.type === "StringLiteral" && !isScaleValue(value.value))
      ) {
        violations.push(`${file}:${node.loc?.start.line} ${property}`);
      }
    }
  });

  return violations;
}

describe("spacing scale", () => {
  it("uses only spacing tokens or zero for margins, padding and gaps", () => {
    const violations: string[] = [];
    for (const file of globSync("src/**/*.{tsx,css}").sort()) {
      const scan = file.endsWith(".css")
        ? findCssViolations
        : findTsxViolations;
      violations.push(...scan({ file, source: readFileSync(file, "utf8") }));
    }
    expect(violations).toEqual([]);
  });

  it.each([
    "p-4",
    "gap-[10px]",
    "md:hover:-mt-4!",
    "[&>p]:px-2",
    "[margin:8px]",
  ])("rejects the off-scale class %s", (utility) => {
    const source = `const page = <main className="${utility}" />;`;
    expect(findTsxViolations({ file: "page.tsx", source })).toEqual([
      expect.stringContaining(utility),
    ]);
  });

  it("rejects off-scale inline styles", () => {
    const source =
      'const page = <main style={{ paddingInline: 4, rowGap: "10px" }} />;';
    expect(findTsxViolations({ file: "page.tsx", source })).toHaveLength(2);
  });

  it("rejects off-scale CSS declarations and applied utilities", () => {
    const source =
      ".panel { margin-block: 4px; padding: 1rem; column-gap: 10px; @apply p-4; }";
    expect(findCssViolations({ file: "app.css", source })).toHaveLength(4);
  });

  it("accepts zero and token-based values and ignores comments", () => {
    const component =
      'const page = <main className="p-0 gap-f8 md:px-f13" style={{ margin: 0 }} />;';
    const css =
      ".panel { margin: 0 var(--spacing-f13); padding: var(--spacing-f8); @apply gap-f5; /* padding: 4px; */ }";

    expect(findTsxViolations({ file: "page.tsx", source: component })).toEqual(
      [],
    );
    expect(findCssViolations({ file: "app.css", source: css })).toEqual([]);
  });
});

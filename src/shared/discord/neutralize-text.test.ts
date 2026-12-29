import { expect, it } from "vitest";
import {
  escapeMarkdown,
  neutralizeCode,
  neutralizeText,
} from "@/shared/discord/neutralize-text";

const FENCE = "\x60\x60\x60";

it("breaks global, user, role and channel mentions", () => {
  expect(
    neutralizeText("@everyone @here <@1> <@!2> <@&3> <#4> @Everyone"),
  ).toBe(
    "@\u200beveryone @\u200bhere <\u200b@1> <\u200b@!2> <\u200b@&3> <\u200b#4> @\u200bEveryone",
  );
});

it("leaves plain text alone and escapes Markdown punctuation in names", () => {
  expect(neutralizeText("team@example.com")).toBe("team@example.com");
  expect(escapeMarkdown("shop_[prod](example)")).toBe(
    "shop\\_\\[prod\\]\\(example\\)",
  );
});

it("replaces lone surrogates while preserving complete emoji", () => {
  expect(neutralizeText("\ud800😀\udc00")).toBe("\ufffd😀\ufffd");
});

it("keeps embedded fences and mentions inert across a long backtick run", () => {
  const text = neutralizeCode(`${FENCE.repeat(100)}<@1> @here`);
  expect(text).not.toContain(FENCE);
  expect(text).not.toContain("<@1>");
  expect(text).not.toContain("@here");
});

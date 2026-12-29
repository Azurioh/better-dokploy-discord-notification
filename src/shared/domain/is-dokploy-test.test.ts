import { describe, expect, it } from "vitest";
import { isDokployTest } from "@/shared/domain/is-dokploy-test";
import {
  DOKPLOY_PAYLOADS,
  withoutDecoration,
} from "@/shared/testing/dokploy-payloads";

describe("isDokployTest", () => {
  it("recognizes the test button with or without decoration", () => {
    expect(isDokployTest(JSON.stringify(DOKPLOY_PAYLOADS.test))).toBe(true);
    expect(
      isDokployTest(JSON.stringify(withoutDecoration(DOKPLOY_PAYLOADS.test))),
    ).toBe(true);
    expect(isDokployTest('{"embeds":[{"title":"Test Notification"}]}')).toBe(
      true,
    );
  });

  it.each([
    "{",
    "null",
    "[]",
    "{}",
    '{"embeds":[{"title":42}]}',
    '{"embeds":[{"title":"Test Notification","footer":{"text":"Other"}}]}',
    '{"embeds":[{"title":"Not a Test Notification"}]}',
    JSON.stringify(DOKPLOY_PAYLOADS.deployment_success),
  ])("rejects a payload other than the test button", (body) => {
    expect(isDokployTest(body)).toBe(false);
  });
});

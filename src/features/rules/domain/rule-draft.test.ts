import { expect, it } from "vitest";
import {
  draftMatches,
  draftPreview,
  newRuleDraft,
  parseRuleDraft,
  toRuleDraft,
} from "@/features/rules/domain/rule-draft";

const NOW = new Date("2026-03-01T04:30:00Z");
const ZONE = "UTC";

it("round-trips sizes and time conditions through the shared schema", () => {
  const draft = { ...newRuleDraft(["1"]), name: "Deploy" };
  const parsed = parseRuleDraft({
    ...draft,
    conditions: [
      { field: "backupSize", operator: "above", value: "500 Mo" },
      { field: "time", operator: "between", value: "22:00 - 06:00" },
    ],
  });
  expect(parsed.success).toBe(true);
  if (parsed.success) {
    expect(parseRuleDraft(toRuleDraft(parsed.data))).toEqual(parsed);
  }
  expect(parseRuleDraft({ ...draft, events: [] }).success).toBe(false);
  expect(parseRuleDraft({ ...draft, destinationIds: [] }).success).toBe(false);
  expect(parseRuleDraft({ ...draft, name: "" }).success).toBe(false);
});

it("uses the latest selected event and matches unsaved conditions even with an inactive rule", () => {
  const draft = newRuleDraft(["1"]);
  const example = draftPreview({
    draft,
    samples: [],
    now: NOW,
    people: [],
    timeZone: ZONE,
  }).event;
  const messages = [
    {
      id: 1,
      event: {
        ...example,
        project: "Studio",
        situations: ["repeated_failures" as const],
      },
    },
  ];
  const inactive = {
    ...draft,
    active: false,
    conditions: [
      { field: "project" as const, operator: "is" as const, value: "Studio" },
    ],
  };
  expect(draftMatches({ draft: inactive, messages, timeZone: ZONE })).toEqual(
    messages,
  );
  expect(
    draftMatches({
      draft: { ...inactive, events: ["repeated_failures"] },
      messages,
      timeZone: ZONE,
    }),
  ).toEqual([]);
  expect(
    draftPreview({
      draft: { ...draft, contentTemplate: "{projet}" },
      samples: messages,
      now: NOW,
      people: [],
      timeZone: ZONE,
    }).message?.content,
  ).toBe("Studio");
});

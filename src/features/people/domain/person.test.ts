import { expect, it } from "vitest";
import { personInput } from "@/features/people/domain/person";

const DISCORD_ID = "00000000000000000001";

it("normalizes the display name and preserves every digit", () => {
  expect(
    personInput.parse({
      name: " @Camille ",
      kind: "user",
      discordId: DISCORD_ID,
    }),
  ).toEqual({
    name: "Camille",
    kind: "user",
    discordId: DISCORD_ID,
  });
});

it.each(["here", "EVERYONE", "@here", " @ Everyone ", "@@", ""])(
  "rejects the name %s",
  (name) => {
    expect(
      personInput.safeParse({ name, kind: "role", discordId: DISCORD_ID })
        .success,
    ).toBe(false);
  },
);

it.each([
  "1234567890123456",
  "000000000000000000001",
  "1000000000000000e1",
  1000000000000000,
])("rejects the Discord ID %s", (discordId) => {
  expect(
    personInput.safeParse({ name: "Équipe", kind: "role", discordId }).success,
  ).toBe(false);
});

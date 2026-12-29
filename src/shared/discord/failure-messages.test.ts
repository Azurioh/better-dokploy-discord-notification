import { expect, it } from "vitest";
import { failureMessages } from "@/shared/discord/failure-messages";

it("gives a specific explanation for refused and uncertain sends", () => {
  expect(failureMessages.webhook_refused.message).toBe(
    "Discord ne reconnaît plus l’adresse de ce salon : le webhook a sans doute été supprimé.",
  );
  expect(failureMessages.delivery_uncertain.message).toBe(
    "Discord n’a pas confirmé la réception. Vérifie le salon avant de renvoyer.",
  );
  expect(
    Object.values(failureMessages).every(
      ({ message, action }) => message.endsWith(".") && action.endsWith("."),
    ),
  ).toBe(true);
});

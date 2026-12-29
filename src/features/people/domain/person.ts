import { z } from "zod";

const NAME_LIMIT = 80;
const RESERVED = new Set(["here", "everyone"]);
const DISCORD_ID = /^[0-9]{17,20}$/;
const LEADING_AT = /^@/;

const kind = z.enum(["user", "role"]);
const name = z
  .string()
  .trim()
  .transform((value) => value.replace(LEADING_AT, "").trim())
  .pipe(
    z
      .string()
      .min(1, "Indique un nom.")
      .max(NAME_LIMIT, "Le nom est trop long.")
      .refine(
        (value) => !value.startsWith("@"),
        "Indique un nom sans @ au début.",
      )
      .refine(
        (value) => !RESERVED.has(value.toLowerCase()),
        "Les noms everyone et here sont réservés.",
      ),
  );
const discordId = z
  .string()
  .trim()
  .regex(DISCORD_ID, "Copie un identifiant Discord de 17 à 20 chiffres.");
const id = z.number().int().positive().safe();

/** Validates and normalizes a person or role from the owner. */
export const personInput = z.object({ kind, name, discordId });
/** Validates edits to a person or role. */
export const updatePersonInput = personInput.extend({ id });
/** Validates a reference to a person or role. */
export const personIdInput = z.object({ id });

/** Represents an editable person or role. */
export type PersonFields = z.infer<typeof personInput>;

/** Represents a person or role in the owner’s list. */
export type Person = PersonFields & { id: number; ruleCount: number };

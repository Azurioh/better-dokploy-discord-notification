import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { getContainer } from "@/app/container.server";
import { requireSession } from "@/app/require-session";
import { ruleTestInput } from "@/features/rules/application/send-rule-test.use-case";
import { RuleError } from "@/features/rules/domain/errors";
import { ruleSchema } from "@/shared/domain/rule";

const ID = z.int().positive();

function validateRule<T>(schema: z.ZodType<T>) {
  return (value: unknown) => {
    const result = schema.safeParse(value);
    if (!result.success) {
      throw new RuleError("rule_invalid");
    }
    return result.data;
  };
}

/** Returns the saved rules and fallback settings. */
export const listRules = createServerFn({ method: "GET" })
  .middleware([requireSession])
  .handler(() => getContainer().listRules.execute());

/** Changes the rule's active state. */
export const toggleRule = createServerFn({ method: "POST" })
  .middleware([requireSession])
  .validator(z.object({ id: ID, active: z.boolean() }))
  .handler(({ data }) => getContainer().toggleRule.execute(data));

/** Selects a destination for notifications with no matching rule. */
export const setDefaultDestination = createServerFn({ method: "POST" })
  .middleware([requireSession])
  .validator(z.object({ destinationId: ID.nullable() }))
  .handler(({ data }) => getContainer().setDefaultDestination.execute(data));

/** Loads saved form values, configuration choices and normalized history. */
export const getRuleEditor = createServerFn({ method: "GET" })
  .middleware([requireSession])
  .validator(z.object({ id: ID.optional() }))
  .handler(({ data }) => getContainer().getRuleEditor.execute(data));

/** Validates and stores a rule's configuration. */
export const saveRule = createServerFn({ method: "POST" })
  .middleware([requireSession])
  .validator(validateRule(z.object({ id: ID.optional(), rule: ruleSchema })))
  .handler(({ data }) => getContainer().saveRule.execute(data));

/** Removes a saved rule. */
export const deleteRule = createServerFn({ method: "POST" })
  .middleware([requireSession])
  .validator(z.object({ id: ID }))
  .handler(({ data }) => getContainer().deleteRule.execute(data));

/** Sends one ping-free test to each selected destination. */
export const sendRuleTest = createServerFn({ method: "POST" })
  .middleware([requireSession])
  .validator(validateRule(ruleTestInput))
  .handler(({ data }) => getContainer().sendRuleTest.execute(data));

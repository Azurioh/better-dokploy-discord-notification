import { useForm, useStore } from "@tanstack/react-form";
import { useQueryClient } from "@tanstack/react-query";
import { useBlocker, useLocation, useNavigate } from "@tanstack/react-router";
import { useRef, useState } from "react";
import type { RuleEditorData } from "@/features/rules/application/get-rule-editor.use-case";
import type { RuleTestResult } from "@/features/rules/application/send-rule-test.use-case";
import {
  conditionError,
  draftMatches,
  draftPreview,
  newRuleDraft,
  parseRuleDraft,
  type RuleDraft,
  toRuleDraft,
} from "@/features/rules/domain/rule-draft";
import {
  deleteRule,
  saveRule,
  sendRuleTest,
} from "@/features/rules/presentation/rules.functions";
import {
  ruleEditorQuery,
  rulesQuery,
} from "@/features/rules/presentation/rules.queries";

declare module "@tanstack/react-router" {
  interface HistoryState {
    savedRuleId?: number;
  }
}

const MENTION_LIMIT_ERROR =
  "Toutes les mentions ne tiennent pas dans le message Discord. Retire des personnes, des rôles ou des mentions générales.";

const FIELD_ERRORS: Record<string, string> = {
  name: "Saisis un nom de 1 à 80 caractères.",
  events: "Choisis au moins un événement.",
  destinationIds: "Choisis au moins un salon.",
  personIds: "Vérifie les personnes à prévenir.",
  contentTemplate: "Limite le texte à 1 500 caractères.",
  titleTemplate: "Limite le titre à 200 caractères.",
};

type Errors = Record<string, string>;

/** Validates editable values and returns messages keyed by their labeled inputs. */
export function validateRuleFields(draft: RuleDraft): Errors {
  const validated = parseRuleDraft(draft);
  if (validated.success) {
    return {};
  }
  const errors: Errors = {};
  for (const { path } of validated.error.issues) {
    const [field, index] = path;
    if (field === "conditions" && typeof index === "number") {
      const error = conditionError(draft.conditions[index]);
      if (error) {
        errors[`condition-${index}`] = error;
      }
    } else {
      const key = String(field);
      errors[key] = FIELD_ERRORS[key] ?? "Vérifie les conditions de la règle.";
    }
  }
  return errors;
}

function focusField(errors: Errors) {
  const fields = document.querySelectorAll<HTMLElement>("[data-rule-field]");
  for (const element of fields) {
    if (errors[element.dataset.ruleField ?? ""]) {
      element.focus();
      return;
    }
  }
}

function initialDraft(data: RuleEditorData): RuleDraft {
  return data.saved
    ? toRuleDraft(data.saved.rule)
    : newRuleDraft(data.destinations.map(({ id }) => String(id)));
}

/** Manages form state, validation and the live preview of an unsaved draft. */
export function useRuleEditor(data: RuleEditorData) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const id = data.saved?.id;
  const savedAfterCreation = useLocation({
    select: ({ state }) => Boolean(id && state.savedRuleId === id),
  });
  const [saved, setSaved] = useState(savedAfterCreation);
  const [checked, setChecked] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const draftRevision = useRef(0);
  const [testPending, setTestPending] = useState(false);
  const [testError, setTestError] = useState("");
  const [testResults, setTestResults] = useState<RuleTestResult[]>([]);
  const form = useForm({ defaultValues: { draft: initialDraft(data) } });
  const draft = useStore(form.store, (state) => state.values.draft);
  const dirty = !useStore(form.store, (state) => state.isDefaultValue);
  const departure = useBlocker({
    shouldBlockFn: () => dirty,
    enableBeforeUnload: dirty,
    withResolver: true,
  });
  const preview = draftPreview({
    draft,
    samples: data.samples,
    now: data.now,
    people: data.people,
    timeZone: data.timeZone,
  });
  const errors = checked ? validateRuleFields(draft) : {};
  if (!preview.message) {
    errors.personIds = MENTION_LIMIT_ERROR;
  }
  const matches = draftMatches({
    draft,
    messages: data.recent,
    timeZone: data.timeZone,
  });

  function clearDraftTest() {
    draftRevision.current += 1;
    setTestResults([]);
    setTestError("");
  }

  return {
    ...data,
    draft,
    pending,
    saved,
    error,
    errors,
    departure,
    preview,
    matches,
    testPending,
    testError,
    testResults,
    async sendTest() {
      const submittedRevision = draftRevision.current;
      setTestResults([]);
      setTestError("");
      setTestPending(true);
      try {
        const results = await sendRuleTest({
          data: {
            rule: draft,
            messageId: preview.messageId,
            timestamp: preview.event.receivedAt.getTime(),
          },
        });
        if (draftRevision.current === submittedRevision) {
          setTestResults(results);
        }
      } catch {
        if (draftRevision.current === submittedRevision) {
          setTestError(
            "Le test n’a pas pu être envoyé. Vérifie le message et les salons, puis réessaie.",
          );
        }
      } finally {
        setTestPending(false);
      }
    },
    change<K extends keyof RuleDraft>(input: {
      field: K;
      value: RuleDraft[K];
    }) {
      form.setFieldValue("draft", (previous) => ({
        ...previous,
        [input.field]: input.value,
      }));
      clearDraftTest();
      setSaved(false);
      setError("");
    },
    async save() {
      const parsed = parseRuleDraft(draft);
      setChecked(true);
      if (!parsed.success || !preview.message) {
        const validation = validateRuleFields(draft);
        if (!preview.message) {
          validation.personIds = MENTION_LIMIT_ERROR;
        }
        requestAnimationFrame(() => focusField(validation));
        return;
      }
      setPending(true);
      setError("");
      try {
        const ruleId = await saveRule({ data: { id, rule: parsed.data } });
        const savedRule = { id: ruleId, rule: parsed.data };
        client.setQueryData(ruleEditorQuery(ruleId).queryKey, {
          ...data,
          saved: savedRule,
        });
        await client.invalidateQueries({ queryKey: rulesQuery.queryKey });
        clearDraftTest();
        form.reset({ draft: toRuleDraft(parsed.data) });
        setSaved(true);
        setChecked(false);
        if (id === undefined) {
          await navigate({
            to: "/regles/$ruleId",
            params: { ruleId: String(ruleId) },
            replace: true,
            ignoreBlocker: true,
            state: { savedRuleId: ruleId },
          });
        }
      } catch {
        setError(
          "La règle n’a pas été enregistrée. Vérifie les salons et les personnes, puis réessaie.",
        );
      } finally {
        setPending(false);
      }
    },
    async remove() {
      if (id === undefined) {
        return;
      }
      setPending(true);
      setError("");
      try {
        await deleteRule({ data: { id } });
        client.removeQueries({ queryKey: ruleEditorQuery(id).queryKey });
        await client.invalidateQueries({ queryKey: rulesQuery.queryKey });
        await navigate({ to: "/regles", ignoreBlocker: true });
      } catch {
        setError("La règle n’a pas été supprimée. Réessaie.");
      } finally {
        setPending(false);
      }
    },
  };
}

/** Represents the editor screen's view model. */
export type RuleEditorViewModel = ReturnType<typeof useRuleEditor>;

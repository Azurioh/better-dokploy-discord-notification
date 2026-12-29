import { useRef, useState } from "react";
import type { RuleChoices } from "@/features/rules/application/ports";
import { conditionWarnings } from "@/features/rules/domain/condition-warnings";
import {
  type ConditionDraft,
  conditionError,
  newCondition,
  OPERATORS,
} from "@/features/rules/domain/rule-draft";
import {
  COMPARISONS,
  CONDITION_GROUPS,
} from "@/features/rules/domain/summarize-rule";
import type { Rule } from "@/shared/domain/rule";
import { Button } from "@/shared/ui/button";
import { SelectField } from "@/shared/ui/select-field";
import { TextField } from "@/shared/ui/text-field";

type Props = {
  conditions: ConditionDraft[];
  events: Rule["events"];
  choices: RuleChoices;
  errors: Record<string, string>;
  onChange: (values: ConditionDraft[]) => void;
};

const MAX_CONDITIONS = 10;
const OPTION_VALUES = {
  serviceType: ["Application", "Compose"],
  databaseType: ["PostgreSQL", "MySQL", "MariaDB", "MongoDB"],
};

function valuesFor(params: {
  condition: ConditionDraft;
  choices: RuleChoices;
}) {
  const { condition, choices } = params;
  let known: string[] = [];
  switch (condition.field) {
    case "project":
      known = choices.projects;
      break;
    case "environment":
      known = choices.environments;
      break;
    case "serviceType":
    case "databaseType":
      known = OPTION_VALUES[condition.field];
      break;
  }
  if (!known.length) {
    return known;
  }
  return [...new Set([...known, condition.value].filter(Boolean))];
}

function isField(value: string): value is ConditionDraft["field"] {
  return Object.hasOwn(OPERATORS, value);
}

/** Edits grouped condition fields and describes missing Dokploy values. */
export function ConditionList({
  conditions,
  events,
  choices,
  errors,
  onChange,
}: Props) {
  const [keys, setKeys] = useState(() => conditions.map((_, index) => index));
  const nextKey = useRef(keys.length);
  const [touched, setTouched] = useState<Set<number>>(new Set());

  function update(params: { index: number; condition: ConditionDraft }) {
    onChange(
      conditions.map((current, position) =>
        position === params.index ? params.condition : current,
      ),
    );
  }

  function remove(index: number) {
    setKeys((previous) => previous.filter((_, position) => position !== index));
    onChange(conditions.filter((_, position) => position !== index));
  }

  function add() {
    const key = nextKey.current++;
    setKeys((previous) => [...previous, key]);
    onChange([...conditions, newCondition("project")]);
  }

  return (
    <div className="flex min-w-0 flex-col gap-f13">
      <div className="grid gap-f3">
        <h2 className="text-[18px]/[26px] font-semibold">Seulement si</h2>
        <p className="text-[15px]/[23px] text-muted">
          Toutes les conditions doivent être remplies. Sans condition, tout ce
          qui est choisi plus haut passe.
        </p>
      </div>
      <ul className="grid min-w-0">
        {conditions.map((condition, index) => {
          const key = keys[index];
          const id = `condition-${index}`;
          const values = valuesFor({ condition, choices });
          const error =
            errors[id] ??
            (touched.has(key) ? conditionError(condition) : undefined);
          const warnings = conditionWarnings({
            field: condition.field,
            events,
          });
          return (
            <li
              key={key}
              className="grid min-w-0 gap-f8 border-t border-line py-f13 md:py-f8"
            >
              <div className="grid min-w-0 grid-cols-2 items-start gap-f8 md:grid-cols-[minmax(0,5fr)_minmax(0,4fr)_minmax(0,5fr)_44px]">
                <SelectField
                  id={`${id}-field`}
                  label="Critère"
                  value={condition.field}
                  onChange={(event) => {
                    const value = event.currentTarget.value;
                    if (isField(value)) {
                      setTouched(
                        (previous) =>
                          new Set([...previous].filter((item) => item !== key)),
                      );
                      update({ index, condition: newCondition(value) });
                    }
                  }}
                >
                  {CONDITION_GROUPS.map(({ label, fields }) => (
                    <optgroup key={label} label={label}>
                      {Object.entries(fields).map(([field, name]) => (
                        <option key={field} value={field}>
                          {name}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </SelectField>
                <SelectField
                  id={`${id}-comparison`}
                  label="Comparaison"
                  value={condition.operator}
                  onChange={(event) => {
                    const value = event.currentTarget.value;
                    const operator = OPERATORS[condition.field].find(
                      (item) => item === value,
                    );
                    if (operator) {
                      update({ index, condition: { ...condition, operator } });
                    }
                  }}
                >
                  {OPERATORS[condition.field].map((operator) => (
                    <option key={operator} value={operator}>
                      {COMPARISONS[operator]}
                    </option>
                  ))}
                </SelectField>
                <div className="min-w-0">
                  {values.length > 0 ? (
                    <SelectField
                      id={id}
                      data-rule-field={id}
                      label="Valeur"
                      error={error}
                      value={condition.value}
                      onChange={(event) =>
                        update({
                          index,
                          condition: {
                            ...condition,
                            value: event.currentTarget.value,
                          },
                        })
                      }
                    >
                      <option value="">Choisir une valeur</option>
                      {values.map((value) => (
                        <option key={value} value={value}>
                          {value}
                        </option>
                      ))}
                    </SelectField>
                  ) : (
                    <TextField
                      hideLabel
                      id={id}
                      data-rule-field={id}
                      label="Valeur"
                      error={error}
                      value={condition.value}
                      onChange={(event) =>
                        update({
                          index,
                          condition: {
                            ...condition,
                            value: event.currentTarget.value,
                          },
                        })
                      }
                      onBlur={() =>
                        setTouched((previous) => new Set(previous).add(key))
                      }
                    />
                  )}
                </div>
                <Button
                  variant="secondary"
                  className="w-full px-f8! md:w-[44px]"
                  aria-label={`Retirer la condition ${index + 1}`}
                  onClick={() => remove(index)}
                >
                  <span className="md:hidden">Retirer</span>
                  <svg
                    aria-hidden="true"
                    className="hidden size-[18px] md:block"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                  >
                    <path d="M6 6l12 12M18 6L6 18" />
                  </svg>
                </Button>
              </div>
              {warnings.map((warning) => (
                <p
                  key={warning}
                  className="rounded-f8 bg-raised px-f13 py-f8 text-[15px]/[23px]"
                >
                  {warning}
                </p>
              ))}
            </li>
          );
        })}
      </ul>
      <div>
        <Button
          variant="secondary"
          className="w-full md:w-auto"
          disabled={conditions.length >= MAX_CONDITIONS}
          onClick={add}
        >
          Ajouter une condition
        </Button>
      </div>
    </div>
  );
}

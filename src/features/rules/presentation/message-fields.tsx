import { useRef } from "react";
import type { RuleDraft } from "@/features/rules/domain/rule-draft";
import { CheckboxField } from "@/shared/ui/checkbox-field";
import { TextField } from "@/shared/ui/text-field";

type TemplateField = "contentTemplate" | "titleTemplate";
type Props = {
  draft: RuleDraft;
  errors: Record<string, string>;
  onTemplate: (input: { field: TemplateField; value: string }) => void;
  onDetails: (keepDetails: boolean) => void;
};
const VARIABLES = [
  "{projet}",
  "{application}",
  "{environnement}",
  "{événement}",
  "{erreur}",
  "{heure}",
];

/** Edits the Discord templates and inserts variables at the latest text cursor. */
export function MessageFields({ draft, errors, onTemplate, onDetails }: Props) {
  const focused = useRef<TemplateField>("contentTemplate");
  const content = useRef<HTMLTextAreaElement>(null);
  const title = useRef<HTMLInputElement>(null);
  const selections = useRef<
    Partial<Record<TemplateField, { from: number; to: number }>>
  >({});

  function remember(params: {
    field: TemplateField;
    element: HTMLInputElement | HTMLTextAreaElement;
  }) {
    const { field, element } = params;
    focused.current = field;
    selections.current[field] = {
      from: element.selectionStart ?? element.value.length,
      to: element.selectionEnd ?? element.value.length,
    };
  }

  function insert(variable: string) {
    const field = focused.current;
    const element = field === "titleTemplate" ? title.current : content.current;
    const current = draft[field];
    const { from, to } = selections.current[field] ?? {
      from: current.length,
      to: current.length,
    };
    const position = from + variable.length;
    onTemplate({
      field,
      value: current.slice(0, from) + variable + current.slice(to),
    });
    requestAnimationFrame(() => {
      element?.focus();
      element?.setSelectionRange(position, position);
      selections.current[field] = { from: position, to: position };
    });
  }

  return (
    <div className="flex min-w-0 flex-col gap-f13">
      <h2 className="text-[18px]/[26px] font-semibold">Avec ce message</h2>
      <div className="flex flex-col gap-f5">
        <label
          className="text-[15px]/[23px] font-semibold"
          htmlFor="rule-content"
        >
          Texte
        </label>
        <textarea
          id="rule-content"
          rows={3}
          ref={content}
          value={draft.contentTemplate}
          data-rule-field="contentTemplate"
          aria-invalid={Boolean(errors.contentTemplate)}
          aria-describedby={
            errors.contentTemplate ? "rule-content-error" : undefined
          }
          onSelect={(event) =>
            remember({ field: "contentTemplate", element: event.currentTarget })
          }
          onFocus={(event) =>
            remember({ field: "contentTemplate", element: event.currentTarget })
          }
          onBlur={(event) =>
            remember({ field: "contentTemplate", element: event.currentTarget })
          }
          onChange={(event) =>
            onTemplate({
              field: "contentTemplate",
              value: event.currentTarget.value,
            })
          }
          className="min-h-[44px] w-full resize-y rounded-f8 border border-field-line bg-page px-f13 py-f8 text-base/6 aria-invalid:border-danger"
        />
        {errors.contentTemplate && (
          <p id="rule-content-error" role="alert" className="text-danger">
            {errors.contentTemplate}
          </p>
        )}
      </div>
      <div className="flex flex-col gap-f5">
        <p className="text-[14px]/[21px] text-muted">
          Ajouter une information de Dokploy
        </p>
        <div className="flex flex-wrap gap-f8">
          {VARIABLES.map((variable) => (
            <button
              type="button"
              className="min-h-[44px] cursor-pointer rounded-f8 border border-line bg-raised px-f13 py-f8 font-mono text-[14px]/[20px] font-medium text-link"
              key={variable}
              onClick={() => insert(variable)}
            >
              {variable}
            </button>
          ))}
        </div>
      </div>
      <TextField
        id="rule-title"
        label="Titre de l’encadré"
        data-rule-field="titleTemplate"
        ref={title}
        error={errors.titleTemplate}
        value={draft.titleTemplate}
        onSelect={(event) =>
          remember({ field: "titleTemplate", element: event.currentTarget })
        }
        onFocus={(event) =>
          remember({ field: "titleTemplate", element: event.currentTarget })
        }
        onBlur={(event) =>
          remember({ field: "titleTemplate", element: event.currentTarget })
        }
        onChange={(event) =>
          onTemplate({
            field: "titleTemplate",
            value: event.currentTarget.value,
          })
        }
      />
      <CheckboxField
        inline
        checked={draft.keepDetails}
        onChange={(event) => onDetails(event.currentTarget.checked)}
      >
        Garder les détails et le lien fournis par Dokploy
      </CheckboxField>
    </div>
  );
}

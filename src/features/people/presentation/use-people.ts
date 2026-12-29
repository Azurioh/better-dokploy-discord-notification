import { useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import type { PersonFields } from "@/features/people/domain/person";
import {
  addPerson,
  deletePerson,
  type listPeople,
  updatePerson,
} from "@/features/people/presentation/people.functions";
import { peopleQuery } from "@/features/people/presentation/people.queries";

const ERROR = z.object({
  code: z.string(),
  context: z
    .object({ rules: z.string().optional(), name: z.string().optional() })
    .optional(),
});

/** Translates people errors into owner-facing feedback. */
export function personErrorMessage(error: unknown): string {
  const { code, context } = ERROR.safeParse(error).data ?? {};
  switch (code) {
    case "person_name_taken":
      return "Ce nom est déjà dans ton carnet. Choisis un autre nom.";
    case "person_id_taken":
      return `Cet identifiant est déjà utilisé par « ${context?.name ?? "une autre entrée"} ».`;
    case "person_in_use":
      return `Cette entrée est utilisée par les règles suivantes : ${context?.rules ?? ""}. Retire-la de ces règles avant de la supprimer.`;
    case "person_not_found":
      return "Cette entrée a changé. Recharge la page et réessaie.";
    default:
      return "L’action a échoué. Réessaie.";
  }
}

/** Makes the people list and actions available to the screen. */
export function usePeople(
  initialData: Awaited<ReturnType<typeof listPeople>> | undefined,
) {
  const client = useQueryClient();
  const query = useQuery({ ...peopleQuery, initialData });
  const refresh = () =>
    client.invalidateQueries({ queryKey: peopleQuery.queryKey });

  return {
    query,
    async add(data: PersonFields) {
      await addPerson({ data });
      await refresh();
    },
    async update(data: PersonFields & { id: number }) {
      await updatePerson({ data });
      await refresh();
    },
    async remove(id: number) {
      await deletePerson({ data: { id } });
      await refresh();
    },
  };
}

/** Represents the people screen's view model. */
export type PeopleViewModel = ReturnType<typeof usePeople>;

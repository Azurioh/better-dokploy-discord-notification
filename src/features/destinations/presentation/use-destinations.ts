import { useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import type { listDestinations } from "@/features/destinations/presentation/destinations.functions";
import {
  addDestination,
  deleteDestination,
  testDestination,
  updateDestination,
} from "@/features/destinations/presentation/destinations.functions";
import { destinationsQuery } from "@/features/destinations/presentation/destinations.queries";
import { failureMessages } from "@/shared/discord/failure-messages";

const ERROR = z.object({
  code: z.string(),
  context: z
    .object({
      name: z.string().optional(),
      rules: z.string().optional(),
      defaultDestination: z.boolean().optional(),
    })
    .optional(),
});

/** Converts a safe destination or Discord error into French feedback. */
export function destinationErrorMessage(error: unknown): string {
  const { code, context } = ERROR.safeParse(error).data ?? {};
  switch (code) {
    case "destination_duplicate":
      return `Cette adresse est déjà utilisée par « ${context?.name ?? "un autre salon"} ».`;
    case "destination_name_taken":
      return "Ce nom est déjà utilisé. Choisis un autre nom.";
    case "destination_invalid_name":
      return "Choisis un nom qui ne contient aucune partie de l’adresse du webhook.";
    case "destination_not_found":
    case "destination_changed":
      return "Ce salon a changé. Recharge la page et réessaie.";
    case "destination_in_use": {
      const usages = [
        context?.rules ? `règles ${context.rules}` : "",
        context?.defaultDestination ? "salon par défaut" : "",
      ]
        .filter(Boolean)
        .join(" et ");
      return `Ce salon est encore utilisé (${usages}). Retire-le de ces réglages avant de le supprimer.`;
    }
    default:
      for (const [failure, { message, action }] of Object.entries(
        failureMessages,
      )) {
        if (code === failure) {
          return message.includes(action) ? message : `${message} ${action}`;
        }
      }
      return "L’action a échoué. Réessaie.";
  }
}

/** Supplies a destination view model without caching credential-bearing mutations. */
export function useDestinations(
  initialData: Awaited<ReturnType<typeof listDestinations>> | undefined,
) {
  const client = useQueryClient();
  const query = useQuery({ ...destinationsQuery, initialData });
  const refresh = () =>
    client.invalidateQueries({ queryKey: destinationsQuery.queryKey });

  return {
    query,
    async add(data: { name: string; address: string }) {
      await addDestination({ data });
      await refresh();
    },
    async update(data: { id: number; name: string; address: string }) {
      await updateDestination({ data });
      await refresh();
    },
    async remove(id: number) {
      await deleteDestination({ data: { id } });
      await refresh();
    },
    async test(id: number) {
      try {
        return await testDestination({ data: { id } });
      } finally {
        await refresh();
      }
    },
  };
}

/** Represents the destination screen's view model. */
export type DestinationsViewModel = ReturnType<typeof useDestinations>;

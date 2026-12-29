import type { FailureCode } from "@/shared/discord/discord-gateway";

/** Translates stable failure codes to a French explanation and next action. */
export const failureMessages = {
  sending_paused: {
    message: "Les envois sont en pause.",
    action: "Reprends les envois après avoir vérifié la restauration.",
  },
  webhook_refused: {
    message:
      "Discord ne reconnaît plus l’adresse de ce salon : le webhook a sans doute été supprimé.",
    action: "Modifie l’adresse du webhook.",
  },
  access_denied: {
    message: "Discord refuse l’accès à ce salon.",
    action: "Vérifie les permissions du webhook dans Discord.",
  },
  invalid_message: {
    message: "Discord a refusé le contenu du message.",
    action: "Vérifie le contenu avant de renvoyer.",
  },
  thread_required: {
    message: "Discord demande un fil de discussion pour ce salon.",
    action: "Ajoute l’identifiant du fil à l’adresse.",
  },
  thread_invalid: {
    message: "Discord refuse le fil de discussion de ce salon.",
    action: "Vérifie le fil et modifie l’adresse.",
  },
  request_rejected: {
    message: "Discord a refusé la demande.",
    action: "Vérifie la configuration du salon.",
  },
  rate_limited: {
    message: "Discord limite temporairement les envois.",
    action: "Attends un instant puis réessaie.",
  },
  discord_unavailable: {
    message: "Discord est temporairement indisponible.",
    action: "Réessaie dans un instant.",
  },
  delivery_uncertain: {
    message:
      "Discord n’a pas confirmé la réception. Vérifie le salon avant de renvoyer.",
    action: "Vérifie le salon avant de renvoyer.",
  },
  invalid_webhook_address: {
    message: "Cette adresse de webhook Discord est invalide.",
    action: "Copie l’adresse du webhook depuis Discord.",
  },
} satisfies Record<FailureCode, { message: string; action: string }>;

import type { EventKind, Situation } from "@/shared/domain/dokploy-event";

/** French labels for notifications and situations in the relay and rule editor. */
export const EVENT_LABELS = {
  deployment_success: "Déploiement réussi",
  deployment_failure: "Déploiement échoué",
  database_backup_success: "Sauvegarde de base réussie",
  database_backup_failure: "Sauvegarde de base échouée",
  volume_backup_success: "Sauvegarde de volume réussie",
  volume_backup_failure: "Sauvegarde de volume échouée",
  dokploy_backup_success: "Sauvegarde de Dokploy réussie",
  dokploy_backup_failure: "Sauvegarde de Dokploy échouée",
  docker_cleanup: "Nettoyage Docker",
  dokploy_restart: "Redémarrage de Dokploy",
  server_threshold: "Alerte serveur",
  late_backup: "Sauvegarde en retard",
  test: "Test de Dokploy",
  unknown: "Message non reconnu",
  back_to_normal: "Retour à la normale",
  repeated_failures: "Échecs répétés",
} satisfies Record<EventKind | Situation, string>;

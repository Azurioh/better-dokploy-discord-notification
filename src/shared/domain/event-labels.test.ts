import { expect, it } from "vitest";
import { EVENT_LABELS } from "@/shared/domain/event-labels";

it("uses the French event and situation labels", () => {
  expect(EVENT_LABELS).toEqual({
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
  });
});

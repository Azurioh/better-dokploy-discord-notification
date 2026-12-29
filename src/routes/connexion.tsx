import { createFileRoute } from "@tanstack/react-router";
import { LoginPage } from "@/features/auth/presentation/login-page";

/** Routes unauthenticated visitors to the owner login form. */
export const Route = createFileRoute("/connexion")({
  component: LoginPage,
  head: () => ({ meta: [{ title: "Connexion" }] }),
});

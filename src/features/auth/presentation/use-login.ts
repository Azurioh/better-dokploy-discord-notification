import { useForm } from "@tanstack/react-form";
import { useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";
import { logIn } from "@/features/auth/presentation/auth.functions";

const credentials = z.object({ password: z.string().min(1) });
const throttleContext = z.object({ minutes: z.int().positive() });

function loginError(error: unknown): string {
  if (typeof error === "object" && error !== null && "code" in error) {
    if (error.code === "auth_wrong_password") {
      return "Mot de passe incorrect.";
    }
    if (error.code === "auth_throttled" && "context" in error) {
      const result = throttleContext.safeParse(error.context);
      if (result.success) {
        return `Trop d’essais. Réessaie dans ${result.data.minutes} minutes.`;
      }
    }
  }
  return "Connexion impossible. Réessaie.";
}

/** Handles the password form, pending state, error feedback, and navigation. */
export function useLogin() {
  const router = useRouter();
  const [error, setError] = useState("");
  const form = useForm({
    defaultValues: { password: "" },
    validators: { onSubmit: credentials },
    onSubmit: async ({ value }) => {
      setError("");
      try {
        await logIn({ data: value });
        await router.navigate({ to: "/reglages", replace: true });
        form.reset();
      } catch (failure) {
        setError(loginError(failure));
      }
    },
  });
  return { form, error, clearError: () => setError("") };
}

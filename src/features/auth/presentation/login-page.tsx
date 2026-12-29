import { useHydrated } from "@tanstack/react-router";
import { useLogin } from "@/features/auth/presentation/use-login";
import { Button } from "@/shared/ui/button";
import { TextField } from "@/shared/ui/text-field";

/** Renders the public owner login screen. */
export function LoginPage() {
  const { form, error, clearError } = useLogin();
  const ready = useHydrated();
  return (
    <main className="flex min-h-svh items-center justify-center px-f13 py-f21">
      <div className="flex w-full max-w-[377px] flex-col gap-f34">
        <div className="flex flex-col gap-f5">
          <h1 className="text-[34px]/[42px] font-bold">Relais</h1>
          <p className="text-[15px]/[23px] text-muted">
            Reçoit les messages de Dokploy et les envoie dans tes salons
            Discord.
          </p>
        </div>
        <form
          method="post"
          className="flex flex-col gap-f21"
          onSubmit={(event) => {
            event.preventDefault();
            void form.handleSubmit();
          }}
        >
          <form.Field name="password">
            {(field) => (
              <TextField
                id="password"
                name={field.name}
                label="Mot de passe"
                type="password"
                autoComplete="current-password"
                disabled={!ready}
                required
                error={error}
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(event) => {
                  clearError();
                  field.handleChange(event.currentTarget.value);
                }}
              />
            )}
          </form.Field>
          <form.Subscribe selector={(state) => state.isSubmitting}>
            {(pending) => (
              <Button
                variant="primary"
                type="submit"
                disabled={!ready || pending}
              >
                {pending ? "Connexion…" : "Se connecter"}
              </Button>
            )}
          </form.Subscribe>
        </form>
      </div>
    </main>
  );
}

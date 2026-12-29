import type { ReactNode } from "react";
import type { useConnection } from "@/features/intake/presentation/use-connection";
import { Button } from "@/shared/ui/button";
import { formatTime } from "@/shared/ui/format-time";
import { StatusDot } from "@/shared/ui/status-dot";

const HEADING = "connection-heading";
const FIELD_STYLE =
  "rounded-f8 border border-line bg-page p-f13 font-mono text-[15px]/[23px]";
const MUTED = "text-[15px]/[23px] text-muted";

type Props = Pick<
  ReturnType<typeof useConnection>,
  "connection" | "copy" | "copyAddress"
> & { replacing: boolean };

function Step({
  number,
  title,
  children,
}: {
  number: number;
  title: string;
  children: ReactNode;
}) {
  return (
    <li className="flex gap-f13 py-f21 not-first:border-t not-first:border-line md:gap-f21">
      <span
        aria-hidden="true"
        className="flex size-f34 shrink-0 items-center justify-center rounded-full bg-selected font-semibold text-link"
      >
        {number}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-f13">
        <h3 className="text-[16px]/[24px] font-semibold">{title}</h3>
        {children}
      </div>
    </li>
  );
}

function CopyIcon() {
  return (
    <svg
      aria-hidden="true"
      width="20"
      height="20"
      className="shrink-0"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="8" y="8" width="12" height="12" rx="2" />
      <path d="M16 8V4H4v12h4" />
    </svg>
  );
}

/** Shows the Dokploy setup instructions and live connection status. */
export function ConnectionCard({
  connection,
  copy,
  copyAddress,
  replacing,
}: Props) {
  const { data } = connection;
  const lastTestAt = data?.lastTestAt ?? null;
  const label = copy.kind === "copied" ? "Adresse copiée" : "Copier l’adresse";
  const testMessage =
    data && lastTestAt !== null
      ? `Test reçu ${formatTime({ timestamp: lastTestAt, now: data.now, timeZone: data.timeZone })}, tout fonctionne`
      : "En attente du test de Dokploy";

  return (
    <section
      aria-labelledby={HEADING}
      className="min-w-0 max-w-[800px] rounded-f13 border border-line bg-surface px-f13 md:px-f21"
    >
      <div className="flex flex-col gap-f3 pt-f21">
        <h2 id={HEADING} className="text-[18px]/[26px] font-semibold">
          Connecter Dokploy
        </h2>
        <p className={MUTED}>
          Dokploy croit parler à Discord : colle cette adresse à la place de
          celle d’un webhook Discord.
        </p>
      </div>
      {connection.isPending && (
        <p role="status" className={`py-f21 ${MUTED}`}>
          Chargement de la connexion…
        </p>
      )}
      {connection.isError && (
        <div className="flex flex-col items-start gap-f8 py-f13">
          <p role="alert" className="text-[15px]/[23px] text-danger">
            Impossible de vérifier la connexion.
          </p>
          <Button
            variant="secondary"
            disabled={connection.isFetching}
            onClick={() => void connection.refetch()}
          >
            Réessayer
          </Button>
        </div>
      )}
      {data && (
        // biome-ignore lint/a11y/noRedundantRoles: Safari drops list semantics for unstyled lists.
        <ol role="list">
          <Step number={1} title="Copie l’adresse du relais">
            <code className={`block wrap-anywhere ${FIELD_STYLE}`}>
              {data.maskedAddress}
            </code>
            {data.canReveal ? (
              <div>
                <Button
                  variant="primary"
                  className="w-full md:w-auto"
                  disabled={copy.kind === "pending" || replacing}
                  onClick={() => void copyAddress()}
                >
                  <CopyIcon />
                  {label}
                </Button>
                <span className="sr-only" role="status">
                  {copy.kind === "copied" && label}
                  {copy.kind === "pending" && "Récupération de l’adresse…"}
                </span>
              </div>
            ) : (
              <p role="alert" className="text-[15px]/[23px] text-danger">
                Impossible de lire l’adresse, par exemple si APP_SECRET a
                changé. Crée une nouvelle adresse ci-dessous.
              </p>
            )}
            {data.canReveal && copy.kind === "failed" && (
              <p role="alert" className="text-[15px]/[23px] text-danger">
                Impossible de récupérer l’adresse. Réessaie.
              </p>
            )}
            {data.canReveal && copy.kind === "manual" && (
              <label className="flex min-w-0 flex-col gap-f5">
                <span className={MUTED}>Adresse à copier manuellement</span>
                <input
                  className={`min-h-[44px] w-full ${FIELD_STYLE}`}
                  readOnly
                  spellCheck={false}
                  value={copy.address}
                  onFocus={(event) => event.currentTarget.select()}
                />
              </label>
            )}
          </Step>
          <Step number={2} title="Colle-la dans Dokploy">
            <p className={MUTED}>
              Dans Dokploy : Settings, Notifications, Add Notification, Discord.
              Colle l’adresse dans Webhook URL et coche tous les événements : le
              tri se fait ici, dans tes règles.
            </p>
          </Step>
          <Step number={3} title="Clique sur Test Notification dans Dokploy">
            <span
              role="status"
              className={`inline-flex items-center gap-f8 text-[15px]/[23px] ${lastTestAt !== null ? "text-success" : "text-muted"}`}
            >
              <StatusDot active={lastTestAt !== null} />
              {testMessage}
            </span>
          </Step>
        </ol>
      )}
    </section>
  );
}

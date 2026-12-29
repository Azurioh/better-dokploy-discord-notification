import { Link } from "@tanstack/react-router";
import type { RecentFailures } from "@/features/activity/application/ports";

const STYLE =
  "flex min-h-[44px] flex-wrap items-center justify-between gap-x-f21 gap-y-f8 rounded-f13 border border-danger-line bg-danger-surface px-f21 py-f13 text-[16px]/[24px] wrap-anywhere";

function channelName(channel: string) {
  return channel.startsWith("#") ? channel : `#${channel}`;
}

/** Links directly to one recent failure or to the failures filter. */
export function FailureBanner({
  failures,
  timeZone,
}: {
  failures: RecentFailures;
  timeZone: string;
}) {
  if (failures.count === 0) {
    return null;
  }
  if (failures.single) {
    const { messageId, channel, failedAt, retrying } = failures.single;
    const time = new Intl.DateTimeFormat("fr-FR", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone,
    }).format(failedAt);
    return (
      <Link
        to="/messages/$messageId"
        params={{ messageId: String(messageId) }}
        className={STYLE}
      >
        <span>
          <strong className="font-semibold">Un envoi a échoué à {time}.</strong>{" "}
          {retrying ? "Renvoi en cours vers le salon" : "Le salon"}{" "}
          <bdi>{channelName(channel)}</bdi>
          {retrying ? "." : " n’a pas reçu le message."}
        </span>
        <span className="font-semibold text-danger">
          {retrying ? "Voir le renvoi" : "Voir et renvoyer"}
        </span>
      </Link>
    );
  }
  return (
    <Link to="/" search={{ filtre: "echecs" }} className={STYLE}>
      <strong className="font-semibold">
        {failures.count} envois ont échoué.
      </strong>
      <span className="font-semibold text-danger">Voir les échecs</span>
    </Link>
  );
}

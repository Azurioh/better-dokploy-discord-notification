import { seriesKey } from "@/features/relay/domain/series-key";
import type {
  EventOutcome,
  RelayEvent,
  Situation,
} from "@/shared/domain/dokploy-event";

const FAILURE_THRESHOLD = 3;

/**
 * Detects a recovery or the start of a repeated failure alert.
 * @param params Current event and earlier outcomes in its own series, newest first.
 * @returns Situations raised by the current event.
 */
export function detectSituations(params: {
  event: RelayEvent;
  previousOutcomes: readonly EventOutcome[];
}): Situation[] {
  const { event, previousOutcomes } = params;
  if (!seriesKey(event)) {
    return [];
  }
  if (event.outcome === "success" && previousOutcomes[0] === "failure") {
    return ["back_to_normal"];
  }
  if (event.outcome !== "failure") {
    return [];
  }
  const priorFailuresNeeded = FAILURE_THRESHOLD - 1;
  let priorFailures = 0;
  while (
    priorFailures <= priorFailuresNeeded &&
    previousOutcomes[priorFailures] === "failure"
  ) {
    priorFailures += 1;
  }
  return priorFailures === priorFailuresNeeded ? ["repeated_failures"] : [];
}

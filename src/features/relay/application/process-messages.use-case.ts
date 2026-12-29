import type {
  MessageRepository,
  MessageTransaction,
  QueuedDelivery,
  RoutingDestination,
  RoutingRule,
  WaitingMessage,
} from "@/features/relay/application/ports";
import { parseDokployMessage } from "@/features/relay/domain/parse-dokploy-message";
import { seriesKey } from "@/features/relay/domain/series-key";
import { detectSituations } from "@/features/relay/domain/situations";
import {
  buildDefaultMessage,
  buildMessage,
} from "@/shared/discord/build-message";
import type { RelayEvent } from "@/shared/domain/dokploy-event";
import { matchesRule } from "@/shared/domain/match-rule";
import type { Clock } from "@/shared/providers/clock";

const MESSAGE_BATCH_SIZE = 50;
const EMPTY_BODY = "";

type ProcessDependencies = {
  repository: MessageRepository;
  clock: Clock;
  toDate: (timestamp: number) => Date;
  timeZone: string;
};

/** Evaluates and freezes the outbound payloads for a normalized event. */
export function routeEvent(input: {
  event: RelayEvent;
  transaction: MessageTransaction;
  timeZone: string;
}): QueuedDelivery[] {
  const { event, transaction, timeZone } = input;
  if (event.kind === "test") {
    return [];
  }
  return buildDeliveries({
    event,
    rules: transaction.getRules(),
    defaultDestination: transaction.findDefaultDestination(),
    timeZone,
  });
}

function buildDeliveries(input: {
  event: RelayEvent;
  rules: RoutingRule[];
  defaultDestination: RoutingDestination | null;
  timeZone: string;
}): QueuedDelivery[] {
  const { event, rules, defaultDestination, timeZone } = input;
  const queued: QueuedDelivery[] = [];
  let matched = false;
  for (const { id, rule, people, destinations } of rules) {
    if (!matchesRule({ rule, event, timeZone })) {
      continue;
    }
    matched = true;
    const payload = buildMessage({ event, rule, people, timeZone });
    for (const destination of destinations) {
      queued.push({ ruleId: id, ruleName: rule.name, destination, payload });
    }
  }
  if (!matched && defaultDestination) {
    queued.push({
      ruleId: null,
      ruleName: null,
      destination: defaultDestination,
      payload: buildDefaultMessage({ event, timeZone }),
    });
  }
  return queued;
}

/** Processes bounded batches of stored intake messages. */
export class ProcessMessages {
  constructor(private readonly dependencies: ProcessDependencies) {}

  /** Evaluates waiting messages in receipt order, holding one transaction each. */
  execute(): void {
    for (let count = 0; count < MESSAGE_BATCH_SIZE; count++) {
      if (
        !this.dependencies.repository.processNext((message, transaction) =>
          this.process({ message, transaction }),
        )
      ) {
        return;
      }
    }
  }

  private process(input: {
    message: WaitingMessage;
    transaction: MessageTransaction;
  }): void {
    const { message, transaction } = input;
    const { clock, toDate, timeZone } = this.dependencies;
    const now = clock.now();
    const receivedAt = toDate(message.receivedAt);
    let parsed: RelayEvent;
    try {
      parsed = parseDokployMessage({
        rawBody: message.rawBody ?? EMPTY_BODY,
        receivedAt,
      });
    } catch {
      parsed = parseDokployMessage({ rawBody: EMPTY_BODY, receivedAt });
    }
    const environmentName =
      parsed.environmentId && !parsed.environmentName
        ? transaction.findEnvironmentName(parsed.environmentId)
        : parsed.environmentName;
    const event = { ...parsed, environmentName };
    let key = seriesKey(event);
    const previousOutcomes = key
      ? transaction.previousOutcomes({ seriesKey: key, beforeId: message.id })
      : [];
    const rules = event.kind === "test" ? [] : transaction.getRules();
    const defaultDestination =
      event.kind === "test" ? null : transaction.findDefaultDestination();
    let evaluated: RelayEvent;
    let deliveries: QueuedDelivery[];
    try {
      evaluated = {
        ...event,
        situations: detectSituations({ event, previousOutcomes }),
      };
      deliveries = buildDeliveries({
        event: evaluated,
        rules,
        defaultDestination,
        timeZone,
      });
    } catch {
      evaluated = parseDokployMessage({ rawBody: EMPTY_BODY, receivedAt });
      key = null;
      deliveries = buildDeliveries({
        event: evaluated,
        rules: [],
        defaultDestination,
        timeZone,
      });
    }
    if (
      evaluated.kind === "deployment_success" &&
      parsed.environmentId &&
      parsed.environmentName
    ) {
      transaction.saveEnvironment({
        id: parsed.environmentId,
        name: parsed.environmentName,
        project: parsed.project,
        now,
      });
    }
    transaction.complete({
      id: message.id,
      event: evaluated,
      seriesKey: key,
      deliveries,
      now,
    });
  }
}

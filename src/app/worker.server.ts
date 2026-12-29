import type { AppConfig } from "@/app/config.server";
import { DeliverDue } from "@/features/relay/application/deliver-due.use-case";
import { ProcessMessages } from "@/features/relay/application/process-messages.use-case";
import { WatchLateBackups } from "@/features/relay/application/watch-late-backups.use-case";
import { DrizzleDeliveryRepository } from "@/features/relay/infrastructure/drizzle-delivery.repository.server";
import { DrizzleMessageRepository } from "@/features/relay/infrastructure/drizzle-message.repository.server";
import { openDatabase } from "@/shared/db/database.server";
import {
  identifyDestinationToken,
  readDestinationToken,
} from "@/shared/discord/destination-token.server";
import { HttpDiscordGateway } from "@/shared/discord/http-discord-gateway.server";
import {
  type Clock,
  monotonicClock,
  systemClock,
} from "@/shared/providers/clock";
import { createSecretBox } from "@/shared/security/secret-box.server";
import { reserveWorker } from "@/shared/worker/heartbeat.server";

const POLL_INTERVAL_MS = 1_000;
const WATCH_INTERVAL_MS = 60_000;
const CLOCK_SKEW_MS = 10_000;
const SHUTDOWN_TIMEOUT_MS = 4_000;
const TICK_ERROR_CODE = "worker_tick_failed";

type TickJobs = {
  process: () => void;
  watch: () => boolean;
  deliver: (canPersist: () => boolean) => Promise<void>;
  close: () => void;
};

function reportWorkerError(code: string): void {
  console.error(code);
}

function toDate(timestamp: number): Date {
  return new Date(timestamp);
}

/** Starts one nonoverlapping relay loop and returns its bounded shutdown function. */
export function startWorkerLoop(input: {
  createJobs: () => TickJobs;
  clock: Clock;
  elapsedClock: Clock;
  log: (code: string) => void;
}): (() => Promise<void>) | null {
  const { createJobs, clock, elapsedClock, log } = input;
  const reservation = reserveWorker();
  if (!reservation) {
    return null;
  }
  const heartbeat = reservation;
  let jobs: TickJobs;
  try {
    jobs = createJobs();
  } catch (error) {
    heartbeat.release();
    throw error;
  }
  let inFlight: Promise<void> | null = null;
  let shutdown: Promise<void> | null = null;
  let stopping = false;
  let canPersist = true;
  let lastWallTime = clock.now();
  let lastElapsedTime = elapsedClock.now();
  let nextWatchAt = lastElapsedTime;

  async function tick(): Promise<void> {
    try {
      jobs.process();
      const wallTime = clock.now();
      const elapsedTime = elapsedClock.now();
      const jumpedForward =
        wallTime - lastWallTime - (elapsedTime - lastElapsedTime) >
        CLOCK_SKEW_MS;
      lastElapsedTime = elapsedTime;
      lastWallTime = wallTime;
      if (elapsedTime >= nextWatchAt && !jumpedForward && jobs.watch()) {
        nextWatchAt = elapsedTime + WATCH_INTERVAL_MS;
      }
      await jobs.deliver(() => canPersist);
      if (!stopping) {
        heartbeat.tick(elapsedClock.now());
      }
    } catch {
      log(TICK_ERROR_CODE);
    }
  }

  function runTick(): void {
    if (!stopping && !inFlight) {
      inFlight = tick().finally(() => {
        inFlight = null;
      });
    }
  }

  async function close(): Promise<void> {
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      if (inFlight) {
        const deadline = new Promise<void>((resolve) => {
          timeout = setTimeout(resolve, SHUTDOWN_TIMEOUT_MS);
        });
        await Promise.race([inFlight, deadline]);
      }
    } finally {
      clearTimeout(timeout);
      canPersist = false;
      try {
        jobs.close();
      } finally {
        heartbeat.release();
      }
    }
  }

  const timer = setInterval(runTick, POLL_INTERVAL_MS);
  timer.unref();
  runTick();

  return () => {
    if (!shutdown) {
      stopping = true;
      heartbeat.deactivate();
      clearInterval(timer);
      shutdown = close();
    }
    return shutdown;
  };
}

function createWorkerJobs(config: AppConfig): TickJobs {
  const database = openDatabase(config.DATA_DIR);
  if (config.SENDING_PAUSED) {
    return {
      process: () => undefined,
      watch: () => true,
      deliver: async () => undefined,
      close: () => database.sqlite.close(),
    };
  }
  const box = createSecretBox(config.APP_SECRET);
  const gateway = new HttpDiscordGateway();
  const messages = new DrizzleMessageRepository({ db: database.db, toDate });
  const dependencies = {
    repository: messages,
    clock: systemClock,
    timeZone: config.TZ,
    toDate,
  };
  const process = new ProcessMessages(dependencies);
  const watch = new WatchLateBackups(dependencies);
  const deliver = new DeliverDue({
    repository: new DrizzleDeliveryRepository(database.db, (credential) =>
      identifyDestinationToken({ credential, decrypt: box.decrypt }),
    ),
    gateway,
    clock: systemClock,
    random: Math.random,
    openAddress(claim) {
      const token = readDestinationToken({
        credential: claim,
        decrypt: box.decrypt,
      });
      return token === null
        ? null
        : {
            webhookId: claim.webhookId,
            token,
            threadId: claim.threadId || null,
          };
    },
  });
  return {
    process: () => process.execute(),
    watch: () => watch.execute(),
    deliver: (canPersist) => deliver.execute(canPersist),
    close: () => database.sqlite.close(),
  };
}

/** Starts the production relay worker using its own SQLite connection. */
export function startRelayWorker(
  config: AppConfig,
): (() => Promise<void>) | null {
  return startWorkerLoop({
    createJobs: () => createWorkerJobs(config),
    clock: systemClock,
    elapsedClock: monotonicClock,
    log: reportWorkerError,
  });
}

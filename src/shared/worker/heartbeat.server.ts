const WORKER_KEY = Symbol.for("relais.worker");
const MAX_AGE_MS = 60_000;

type WorkerState = { lastTickAt: number | null };
const processState: typeof globalThis & { [WORKER_KEY]?: WorkerState } =
  globalThis;

/** Reserves the single process-local worker slot across server bundles. */
export function reserveWorker() {
  if (processState[WORKER_KEY]) {
    return null;
  }
  const state: WorkerState = { lastTickAt: null };
  processState[WORKER_KEY] = state;
  return {
    tick(now: number): void {
      state.lastTickAt = now;
    },
    deactivate(): void {
      state.lastTickAt = null;
    },
    release(): void {
      if (processState[WORKER_KEY] === state) {
        delete processState[WORKER_KEY];
      }
    },
  };
}

/** Reports whether a worker has completed a recent tick. */
export function hasFreshHeartbeat(now: number): boolean {
  const lastTickAt = processState[WORKER_KEY]?.lastTickAt;
  return (
    lastTickAt != null && now >= lastTickAt && now - lastTickAt <= MAX_AGE_MS
  );
}

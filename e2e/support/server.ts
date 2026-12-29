import { type ChildProcess, spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { test as base, expect } from "@playwright/test";
import { TEST_PASSWORD, testEnvironment } from "./seed";

const HOST = "127.0.0.1";
const READY_TIMEOUT_MS = 15_000;
const POLL_DELAY_MS = 50;
const STOP_TIMEOUT_MS = 3_000;

type Server = {
  origin: string;
  dataDir: string;
  restart(password: string, sendingPaused?: boolean): Promise<void>;
};

async function freePort(): Promise<number> {
  const socket = createServer();
  socket.listen(0, HOST);
  await once(socket, "listening");
  const address = socket.address();
  await new Promise<void>((resolve, reject) => {
    socket.close((error) => {
      if (error) {
        reject(error);
        return;
      }
      resolve();
    });
  });
  if (address === null || typeof address === "string") {
    throw new TypeError("Expected a TCP port");
  }
  return address.port;
}

async function stop(child: ChildProcess | undefined) {
  if (!child || child.exitCode !== null || child.signalCode !== null) {
    return;
  }
  const exited = once(child, "exit");
  const killTimer = setTimeout(() => child.kill("SIGKILL"), STOP_TIMEOUT_MS);
  try {
    child.kill("SIGTERM");
    await exited;
  } finally {
    clearTimeout(killTimer);
  }
}

async function waitForHealth(params: { child: ChildProcess; origin: string }) {
  const { child, origin } = params;
  const deadline = Date.now() + READY_TIMEOUT_MS;
  while (
    Date.now() < deadline &&
    child.exitCode === null &&
    child.signalCode === null
  ) {
    try {
      const response = await fetch(`${origin}/api/health`, {
        signal: AbortSignal.timeout(5000),
      });
      await response.body?.cancel();
      if (response.ok) {
        return;
      }
    } catch {
      // The socket may not be listening during boot.
    }
    await delay(POLL_DELAY_MS);
  }
  throw new TypeError(
    `Production server failed to become ready (exit ${child.exitCode}).`,
  );
}

/** Supplies a separate production server and database to each browser test. */
export const test = base.extend<{ relay: Server; publicOrigin: string | null }>(
  {
    publicOrigin: [null, { option: true }],
    relay: async ({ publicOrigin }, use) => {
      const port = await freePort();
      const origin = `http://${HOST}:${port}`;
      const dataDir = await mkdtemp(join(tmpdir(), "relais-browser-"));
      let child: ChildProcess | undefined;
      async function restart(password: string, sendingPaused?: boolean) {
        await stop(child);
        child = spawn(process.execPath, [".output/server/index.mjs"], {
          env: {
            ...testEnvironment({
              port,
              dataDir,
              password,
              appUrl: publicOrigin ?? origin,
            }),
            SENDING_PAUSED: sendingPaused ? "true" : "false",
          },
          stdio: ["ignore", "ignore", "inherit"],
        });
        await waitForHealth({ child, origin });
      }
      try {
        await restart(TEST_PASSWORD);
        await use({ origin, dataDir, restart });
      } finally {
        await stop(child);
        await rm(dataDir, { recursive: true, force: true });
      }
    },
  },
);

/** Playwright assertions for tests using the relay fixtures. */
export { expect };

/** Attempts to start production with a single absent or invalid setting. */
export async function checkStartupFailure(params: {
  variable: string;
  value: string | undefined;
}) {
  const { variable, value } = params;
  const port = await freePort();
  const dataDir = await mkdtemp(join(tmpdir(), "relais-browser-"));
  try {
    const env = testEnvironment({
      port,
      dataDir,
      password: TEST_PASSWORD,
      appUrl: `http://${HOST}:${port}`,
    });
    return spawnSync(process.execPath, [".output/server/index.mjs"], {
      env: { ...env, [variable]: value },
      encoding: "utf8",
      timeout: READY_TIMEOUT_MS,
      killSignal: "SIGKILL",
    });
  } finally {
    await rm(dataDir, { recursive: true, force: true });
  }
}

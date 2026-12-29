import { definePlugin } from "nitro";
import { useNitroHooks } from "nitro/app";
import { boot } from "@/app/boot.server";
import { ConfigurationError, getConfig } from "@/app/config.server";
import { startRelayWorker } from "@/app/worker.server";

export default definePlugin(async () => {
  try {
    const config = getConfig();
    await boot(config);
    const stop = startRelayWorker(config);
    if (stop) {
      useNitroHooks().hook("close", stop);
    }
  } catch (error) {
    console.error(
      error instanceof ConfigurationError
        ? error.message
        : "Relay initialization failed.",
    );
    process.exit(1);
  }
});

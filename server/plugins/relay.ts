import { definePlugin } from "nitro";
import { boot } from "@/app/boot.server";
import { ConfigurationError, getConfig } from "@/app/config.server";

export default definePlugin(async () => {
  try {
    await boot(getConfig());
  } catch (error) {
    console.error(
      error instanceof ConfigurationError
        ? error.message
        : "Relay initialization failed.",
    );
    process.exit(1);
  }
});

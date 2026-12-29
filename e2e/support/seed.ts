/** A fake configuration used only by the browser tests. */
export const TEST_PASSWORD = "browser-test-password";
const TEST_SECRET = "fake-browser-test-secret-at-least-32-characters";

const DISCORD_TRANSPORT = `
const fetchNetwork = globalThis.fetch;
globalThis.fetch = async (input, options) => {
  const url = new URL(input instanceof Request ? input.url : input);
  if (url.hostname !== "discord.com") {
    return fetchNetwork(input, options);
  }
  if (options?.redirect !== "error" || url.protocol !== "https:" || !url.pathname.startsWith("/api/v10/webhooks/")) {
    throw new TypeError("Unexpected Discord request");
  }
  const token = url.pathname.split("/").at(-1);
  if (options.method === "GET") {
    return Response.json({ name: "Studio" });
  }
  if (token === "fake-token-for-failed-test") {
    return Response.json({ code: 10015 }, { status: 404 });
  }
  return Response.json({ id: "100000000000000009" });
};
`;

/** Builds the isolated server environment for a test process. */
export function testEnvironment(params: {
  port: number;
  dataDir: string;
  password: string;
  appUrl: string;
}) {
  const { port, dataDir, password, appUrl } = params;
  return {
    NODE_ENV: "production",
    NODE_OPTIONS: `--import=data:text/javascript;base64,${Buffer.from(DISCORD_TRANSPORT).toString("base64")}`,
    HOST: "127.0.0.1",
    PORT: String(port),
    APP_URL: appUrl,
    APP_PASSWORD: password,
    APP_SECRET: TEST_SECRET,
    DATA_DIR: dataDir,
    TZ: "Europe/Paris",
  };
}

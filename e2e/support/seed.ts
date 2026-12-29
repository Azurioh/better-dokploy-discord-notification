/** A fake configuration used only by the browser tests. */
export const TEST_PASSWORD = "browser-test-password";
const TEST_SECRET = "fake-browser-test-secret-at-least-32-characters";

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
    HOST: "127.0.0.1",
    PORT: String(port),
    APP_URL: appUrl,
    APP_PASSWORD: password,
    APP_SECRET: TEST_SECRET,
    DATA_DIR: dataDir,
    TZ: "Europe/Paris",
  };
}

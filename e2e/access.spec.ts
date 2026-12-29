import type { Page, Request } from "@playwright/test";
import { TEST_PASSWORD } from "./support/seed";
import { checkStartupFailure, expect, test } from "./support/server";

const RPC_PATH = "/_serverFn/";
const UNKNOWN_ORIGIN = "https://other.invalid";
const PROXY_ORIGIN = "https://relay.example.test";
const PASSWORD_LABEL = "Mot de passe";
const LOGIN_BUTTON = "Se connecter";

function isRpc(request: Request) {
  return new URL(request.url()).pathname.includes(RPC_PATH);
}

function rpcHeaders(params: { request: Request; origin: string }) {
  return {
    "content-type": params.request.headers()["content-type"],
    "x-tsr-serverfn": "true",
    origin: params.origin,
  };
}

async function logIn(params: { page: Page; password: string }) {
  const { page, password } = params;
  await page.getByLabel(PASSWORD_LABEL).fill(password);
  await page.getByLabel(PASSWORD_LABEL).press("Enter");
}

test("restricts access, persists appearance and logs out without CSP violations", async ({
  page,
  relay,
  browser,
}) => {
  const violations: string[] = [];
  page.on("console", (message) => {
    if (/content security policy|violates.*directive/i.test(message.text())) {
      violations.push(message.text());
    }
  });

  const health = await page.request.get(`${relay.origin}/api/health`);
  expect(health.status()).toBe(200);
  expect(await health.json()).toEqual({ status: "ok" });

  await page.emulateMedia({ colorScheme: "dark" });
  const response = await page.goto(relay.origin);
  expect(response?.headers()["content-security-policy"]).toMatch(
    /'nonce-[A-Za-z0-9+/=]+'/,
  );
  expect(response?.headers()["cache-control"]).toBe("no-store");
  await expect(page).toHaveURL(`${relay.origin}/connexion`);
  await expect(page.getByRole("navigation")).toHaveCount(0);
  await expect(page.getByRole("button", { name: LOGIN_BUTTON })).toHaveCSS(
    "min-height",
    "44px",
  );
  await expect(page.getByRole("heading", { name: "Relais" })).toHaveCSS(
    "font-size",
    "34px",
  );
  expect((await page.getByLabel(PASSWORD_LABEL).boundingBox())?.width).toBe(
    page.viewportSize()?.width === 390 ? 364 : 377,
  );

  await logIn({ page, password: "wrong-fake-password" });
  await expect(page.getByRole("alert")).toHaveText("Mot de passe incorrect.");
  await expect(page.getByLabel(PASSWORD_LABEL)).toHaveAttribute(
    "aria-invalid",
    "true",
  );
  await logIn({ page, password: TEST_PASSWORD });
  await expect(page).toHaveURL(`${relay.origin}/reglages`);
  await expect(page.getByRole("heading", { name: "Réglages" })).toBeVisible();
  await expect(page.getByRole("navigation").getByRole("link")).toHaveText([
    "Activité",
    "Règles",
    "Destinations",
    "Personnes",
    "Réglages",
  ]);
  await expect(page.getByRole("heading", { name: "Réglages" })).toHaveCSS(
    "font-size",
    page.viewportSize()?.width === 390 ? "26px" : "34px",
  );
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    page.viewportSize()?.width,
  );
  const footer = page.getByRole("navigation").locator("..");
  await expect(footer).toHaveCSS(
    "position",
    page.viewportSize()?.width === 390 ? "fixed" : "static",
  );

  const themeRequest = page.waitForRequest(
    (request) => isRpc(request) && request.method() === "POST",
  );
  await page.getByRole("button", { name: "Clair" }).click();
  const theme = await themeRequest;
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(page.locator("html")).toHaveCSS(
    "background-color",
    "rgb(244, 245, 248)",
  );
  await page.reload();
  await expect(page.getByRole("button", { name: "Clair" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  const guest = await browser.newContext();
  try {
    const denied = await guest.request.fetch(theme.url(), {
      method: theme.method(),
      data: theme.postData() ?? undefined,
      headers: rpcHeaders({ request: theme, origin: relay.origin }),
    });
    expect(denied.status()).toBe(401);
  } finally {
    await guest.close();
  }
  const forbidden = await page.request.fetch(theme.url(), {
    method: theme.method(),
    data: theme.postData() ?? undefined,
    headers: rpcHeaders({ request: theme, origin: UNKNOWN_ORIGIN }),
  });
  expect(forbidden.status()).toBe(403);

  await page.getByRole("button", { name: "Sombre" }).click();
  await expect(page.locator("html")).toHaveCSS(
    "background-color",
    "rgb(17, 18, 20)",
  );
  await page.getByRole("button", { name: "Se déconnecter" }).click();
  await expect(page).toHaveURL(`${relay.origin}/connexion`);
  await page.goto(`${relay.origin}/reglages`);
  await expect(page).toHaveURL(`${relay.origin}/connexion`);
  expect(violations).toEqual([]);
});

test("keeps a session on restart and revokes it on password change", async ({
  page,
  relay,
}) => {
  await page.goto(`${relay.origin}/connexion`);
  await logIn({ page, password: TEST_PASSWORD });
  await expect(page).toHaveURL(`${relay.origin}/reglages`);
  const cookies = await page.context().cookies();
  expect(cookies.find(({ name }) => name === "relais_session")).toMatchObject({
    httpOnly: true,
    sameSite: "Lax",
    secure: false,
    path: "/",
  });

  await relay.restart(TEST_PASSWORD);
  await page.reload();
  await expect(page).toHaveURL(`${relay.origin}/reglages`);
  await relay.restart("updated-browser-test-password");
  await page.reload();
  await expect(page).toHaveURL(`${relay.origin}/connexion`);
});

test("throttles by the right-most proxy address", async ({ page, relay }) => {
  await page.goto(`${relay.origin}/connexion`);
  const loginRequest = page.waitForRequest(
    (request) => isRpc(request) && request.method() === "POST",
  );
  await logIn({ page, password: "wrong-fake-password" });
  const login = await loginRequest;
  await expect(page.getByRole("alert")).toHaveText("Mot de passe incorrect.");
  for (let attempt = 0; attempt < 6; attempt++) {
    const result = await page.request.fetch(login.url(), {
      method: login.method(),
      data: login.postData() ?? undefined,
      headers: {
        ...rpcHeaders({ request: login, origin: relay.origin }),
        "X-Forwarded-For": `192.0.2.${attempt + 1}, 192.0.2.55`,
      },
    });
    expect(result.status()).toBe(attempt < 5 ? 401 : 429);
  }
});

test.describe("behind a TLS-terminating proxy", () => {
  test.use({ publicOrigin: PROXY_ORIGIN });

  test("accepts the configured origin while listening on HTTP", async ({
    page,
    relay,
  }) => {
    await page.goto(`${relay.origin}/connexion`);
    const loginRequest = page.waitForRequest(
      (request) => isRpc(request) && request.method() === "POST",
    );
    await logIn({ page, password: TEST_PASSWORD });
    const login = await loginRequest;
    const valid = await page.request.fetch(login.url(), {
      method: login.method(),
      data: login.postData() ?? undefined,
      headers: rpcHeaders({ request: login, origin: PROXY_ORIGIN }),
    });
    expect(valid.status()).toBe(200);
    expect(valid.headers()["set-cookie"]).toMatch(
      /__Host-relais_session=.+;.*Secure/,
    );
    const invalid = await page.request.fetch(login.url(), {
      method: login.method(),
      data: login.postData() ?? undefined,
      headers: rpcHeaders({ request: login, origin: relay.origin }),
    });
    expect(invalid.status()).toBe(403);
  });
});

test("exits before listening with absent or invalid configuration", async () => {
  for (const { variable, value } of [
    { variable: "APP_PASSWORD", value: undefined },
    { variable: "APP_SECRET", value: "fake-invalid-key" },
  ]) {
    const startup = await checkStartupFailure({ variable, value });
    expect(startup.status).toBe(1);
    expect(startup.stderr.trim()).toBe(
      `Invalid or missing configuration: ${variable}`,
    );
    expect(startup.stdout).toBe("");
  }
});

test("uses security headers and immutable caching for public assets", async ({
  page,
  relay,
}) => {
  const login = await page.goto(`${relay.origin}/connexion`);
  expect(login?.headers()["content-security-policy"]).toMatch(
    /'nonce-[A-Za-z0-9+/=]+'/,
  );
  expect(login?.headers()["cache-control"]).toBe("no-store");
  const stylesheetLinks = page.locator('link[rel="stylesheet"]');
  expect(await stylesheetLinks.count()).toBeGreaterThan(0);
  const links = await page
    .locator('link[rel="stylesheet"], link[rel="modulepreload"]')
    .evaluateAll((elements) =>
      elements.map((element) => element.getAttribute("href") ?? ""),
    );
  for (const link of links) {
    const asset = await page.request.get(new URL(link, relay.origin).href);
    expect(asset.status()).toBe(200);
    expect(asset.headers()).toMatchObject({
      "content-security-policy":
        "default-src 'self'; script-src 'none'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
      "referrer-policy": "no-referrer",
      "x-content-type-options": "nosniff",
      "cache-control": "public, max-age=31536000, immutable",
    });
    expect(asset.headers().etag).toBeTruthy();
    expect((await asset.body()).length).toBeGreaterThan(0);
  }
});

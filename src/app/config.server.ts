import { z } from "zod";

const DEFAULT_PORT = 3000;
const MAX_PORT = 65535;
const MIN_PASSWORD_LENGTH = 12;
const MIN_SECRET_LENGTH = 32;
const ORIGIN = /^https?:\/\/[^/?#\\\s]+\/?$/i;

const schema = z.object({
  APP_URL: z
    .url({ protocol: /^https?$/ })
    .refine((value) => {
      const url = URL.parse(value);
      return (
        url !== null &&
        ORIGIN.test(value) &&
        url.pathname === "/" &&
        !url.username &&
        !url.password
      );
    })
    .transform((value) => new URL(value).origin),
  APP_PASSWORD: z.string().min(MIN_PASSWORD_LENGTH),
  APP_SECRET: z.string().min(MIN_SECRET_LENGTH),
  DATA_DIR: z.string().min(1).default("./data"),
  SENDING_PAUSED: z
    .enum(["true", "false"])
    .prefault("false")
    .transform((value) => value === "true"),
  TZ: z.string().refine(isTimeZone).default("Europe/Paris"),
  PORT: z
    .string()
    .regex(/^\d+$/)
    .transform(Number)
    .pipe(z.int().min(1).max(MAX_PORT))
    .prefault(String(DEFAULT_PORT)),
});

function isTimeZone(value: string) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return !/^[+-]/.test(value);
  } catch {
    return false;
  }
}

/** Validated private application settings. */
export type AppConfig = z.output<typeof schema>;

/** Identifies invalid settings without exposing their values. */
export class ConfigurationError extends Error {
  constructor(variables: readonly string[]) {
    super(`Invalid or missing configuration: ${variables.join(", ")}`);
  }
}

/** Validates and normalizes application settings supplied by the environment. */
export function parseConfig(
  environment: Record<string, string | undefined>,
): AppConfig {
  const result = schema.safeParse(environment);
  if (!result.success) {
    throw new ConfigurationError([
      ...new Set(result.error.issues.map((issue) => String(issue.path[0]))),
    ]);
  }
  return result.data;
}

const CONFIG_KEY = Symbol.for("relais.config");
const processState: typeof globalThis & { [CONFIG_KEY]?: AppConfig } =
  globalThis;

/** Reads the settings once per process, including across server bundles. */
export function getConfig(): AppConfig {
  processState[CONFIG_KEY] ??= parseConfig(process.env);
  return processState[CONFIG_KEY];
}

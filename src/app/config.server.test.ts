import { expect, it } from "vitest";
import { ConfigurationError, parseConfig } from "@/app/config.server";

const required = {
  APP_URL: "https://relay.example.test/",
  APP_PASSWORD: "fake-owner-password",
  APP_SECRET: "fake-local-configuration-encryption-secret",
};

it("normalizes the public origin and applies defaults", () => {
  expect(parseConfig(required)).toEqual({
    ...required,
    APP_URL: "https://relay.example.test",
    DATA_DIR: "./data",
    TZ: "Europe/Paris",
    PORT: 3000,
    SENDING_PAUSED: false,
  });
});

it.each([
  ["APP_URL", "https://relay.example.test/path"],
  ["APP_URL", "https://fake-owner@relay.example.test"],
  ["APP_URL", "ftp://relay.example.test"],
  ["APP_URL", "fake-invalid-origin"],
  ["APP_PASSWORD", "short"],
  ["APP_SECRET", "fake-too-short"],
  ["DATA_DIR", ""],
  ["TZ", "+01:00"],
  ["TZ", "Wrong/Location"],
  ["PORT", "65536"],
])("reports %s without exposing its value", (key, value) => {
  expect(() => parseConfig({ ...required, [key]: value })).toThrow(
    new ConfigurationError([key]),
  );
});

it("names all missing settings", () => {
  expect(() => parseConfig({})).toThrow(
    new ConfigurationError(["APP_URL", "APP_PASSWORD", "APP_SECRET"]),
  );
});

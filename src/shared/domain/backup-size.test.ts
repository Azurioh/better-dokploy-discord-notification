import { expect, it } from "vitest";
import {
  formatBackupSize,
  parseBackupSize,
  parseDokployBackupSize,
} from "@/shared/domain/backup-size";

it.each([
  ["1 o", 1],
  ["2 Ko", 2048],
  ["500 Mo", 524288000],
  ["1,5 Go", 1610612736],
  ["1 To", 1099511627776],
  [" 0 mo ", 0],
])("parses %s as whole bytes", (text, bytes) => {
  expect(parseBackupSize(text)).toBe(bytes);
});

it.each([
  "",
  "Mo",
  "-1 Mo",
  "1.5.0 Go",
  "1 GB",
  "999999999999999 Mo",
  "1 Mo followed by text",
])("rejects invalid size %s", (text) => {
  expect(parseBackupSize(text)).toBeNull();
});

it("reads exact Dokploy bytes and handles fallback sizes", () => {
  expect(parseDokployBackupSize("12.40 MB (13002342 bytes)")).toBe(13002342);
  expect(parseDokployBackupSize("12.40 MB")).toBe(13002342);
  expect(parseDokployBackupSize("0 bytes")).toBe(0);
  expect(parseDokployBackupSize("Unknown size")).toBeNull();
  expect(formatBackupSize(1610612736)).toBe("1,5 Go");
});

import { describe, expect, it } from "vitest";
import { parseTheme } from "@/shared/ui/theme/theme";

describe("parseTheme", () => {
  it.each(["auto", "dark", "light"])(
    "keeps the supported value %s",
    (value) => {
      expect(parseTheme(value)).toBe(value);
    },
  );

  it.each([undefined, "", "system", "LIGHT", " dark "])(
    "uses automatic theme for %s",
    (value) => {
      expect(parseTheme(value)).toBe("auto");
    },
  );
});

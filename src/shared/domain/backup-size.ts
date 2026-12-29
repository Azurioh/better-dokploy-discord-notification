const BYTES_PER_UNIT = 1024;
const UNITS = ["o", "Ko", "Mo", "Go", "To"] as const;
const INPUT_UNITS = ["o", "ko", "mo", "go", "to"];
const SIZE_INPUT = /^(\d+(?:[.,]\d+)?)\s*(o|ko|mo|go|to)$/i;
const DOKPLOY_EXACT_SIZE = /\((\d+) bytes\)$/i;
const DOKPLOY_DISPLAY_SIZE = /^(\d+(?:[.,]\d+)?)\s*(bytes|b|kb|mb|gb|tb)$/i;
const DOKPLOY_UNITS = ["b", "kb", "mb", "gb", "tb"];

/**
 * Parses the French size input used by rule conditions.
 * @param text Size and unit.
 * @returns Whole bytes or null for invalid input.
 */
export function parseBackupSize(text: string): number | null {
  const match = SIZE_INPUT.exec(text.trim());
  if (!match) {
    return null;
  }
  return toBytes({
    amount: match[1],
    exponent: INPUT_UNITS.indexOf(match[2].toLowerCase()),
  });
}

/**
 * Reads a Dokploy size, preferring its exact byte count.
 * @param text The embed field value.
 * @returns Whole bytes or null for unknown or invalid sizes.
 */
export function parseDokployBackupSize(text: string): number | null {
  const value = text.trim();
  const exact = DOKPLOY_EXACT_SIZE.exec(value);
  if (exact) {
    return toBytes({ amount: exact[1], exponent: 0 });
  }
  const display = DOKPLOY_DISPLAY_SIZE.exec(value);
  if (!display) {
    return null;
  }
  const unit = display[2].toLowerCase();
  return toBytes({
    amount: display[1],
    exponent: unit === "bytes" ? 0 : DOKPLOY_UNITS.indexOf(unit),
  });
}

function toBytes(params: { amount: string; exponent: number }): number | null {
  const bytes = Math.round(
    Number(params.amount.replace(",", ".")) * BYTES_PER_UNIT ** params.exponent,
  );
  return Number.isSafeInteger(bytes) ? bytes : null;
}

/**
 * Formats a byte count for a French message.
 * @param bytes Whole bytes.
 * @returns A display size in a binary unit.
 */
export function formatBackupSize(bytes: number): string {
  let index = 0;
  let amount = bytes;
  while (amount >= BYTES_PER_UNIT && index < UNITS.length - 1) {
    amount /= BYTES_PER_UNIT;
    index += 1;
  }
  return `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(amount)} ${UNITS[index]}`;
}

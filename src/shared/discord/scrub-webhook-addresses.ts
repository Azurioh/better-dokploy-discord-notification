const MASK = "••••••••";
const CREDENTIAL_FIELD =
  /("(?:webhook_?id|webhook_?token|token_?encrypted)"\s*:\s*)"(?:[^"\\]|\\.)*"/gi;
const ESCAPED_CHARACTER = /%(?:25)?([0-9a-f]{2})|\\\//gi;
const WRAP = String.raw`[\r\n\u200b][ \t\r\n\u200b]*`;
const GAP = String.raw`[ \t\r\n\u200b]*`;
const slash = `/${GAP}`;
const webhookId = `[0-9](?:(?:${WRAP})?[0-9]){0,19}`;
// A network error followed by a process exit status belongs to the surrounding log.
const diagnosticTrailer = String.raw`[\r\n]+[ \t]*(?:ECONNREFUSED|ECONNRESET|ENOTFOUND|ETIMEDOUT)[\r\n]+[ \t]*(?:Killed|Terminated)(?=[\r\n]|$)`;
const tokenBoundary = String.raw`(?:[ \t]*(?=[\r\n\u200b]|$)|[<>"'?#)])`;
const token = `[A-Za-z0-9_-]+(?:(?!${diagnosticTrailer})${WRAP}[A-Za-z0-9_-]+(?=${tokenBoundary}))*`;
const webhookAddress = new RegExp(
  `(?:https?:${GAP}${slash}${slash}[^\\s/<>"']+${GAP})?` +
    `${slash}${wrappedWord("api")}${GAP}${slash}(?:v[0-9]+${GAP}${slash})?` +
    `${wrappedWord("webhooks")}${GAP}${slash}(?:${webhookId}|${wrappedWord("dokploy")})${GAP}${slash}` +
    `${token}(?:\\?thread_id=[0-9]+)?`,
  "gi",
);

function wrappedWord(word: string): string {
  return [...word].join(`(?:${WRAP})?`);
}

/** Masks webhook credentials in public text, including escaped and line-wrapped URLs. */
export function scrubWebhookAddresses(text: string): string {
  const fieldsMasked = text.replace(CREDENTIAL_FIELD, `$1"${MASK}"`);
  if (!fieldsMasked.includes("%") && !fieldsMasked.includes("\\/")) {
    return fieldsMasked.replace(webhookAddress, MASK);
  }
  let offset = 0;
  let normalized = "";
  const escapes: { end: number; extra: number }[] = [];
  let extra = 0;
  for (const match of fieldsMasked.matchAll(ESCAPED_CHARACTER)) {
    const start = match.index;
    const value = match[1]
      ? String.fromCharCode(Number.parseInt(match[1], 16))
      : "/";
    normalized += fieldsMasked.slice(offset, start) + value;
    extra += match[0].length - 1;
    escapes.push({ end: normalized.length, extra });
    offset = start + match[0].length;
  }
  normalized += fieldsMasked.slice(offset);
  let result = "";
  let originalEnd = 0;
  let escapeIndex = 0;
  for (const match of normalized.matchAll(webhookAddress)) {
    while (escapes[escapeIndex] && escapes[escapeIndex].end <= match.index) {
      escapeIndex += 1;
    }
    const start = match.index + (escapes[escapeIndex - 1]?.extra ?? 0);
    const end = match.index + match[0].length;
    while (escapes[escapeIndex] && escapes[escapeIndex].end <= end) {
      escapeIndex += 1;
    }
    result += fieldsMasked.slice(originalEnd, start) + MASK;
    originalEnd = end + (escapes[escapeIndex - 1]?.extra ?? 0);
  }
  return result + fieldsMasked.slice(originalEnd);
}

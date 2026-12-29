const ZERO_WIDTH_SPACE = "\u200b";
const MENTION_START = /<(?=[@#])|@(?=everyone|here)/gi;
const MARKDOWN_SPECIAL = /[\\\x60*_~|>#[\]()<!]/g;
const CODE_FENCE = /\x60(?=\x60\x60)/g;

/**
 * Makes Discord mention syntax inert in copied text.
 * @param text Content, template or embed text.
 * @returns Text with mention tokens broken.
 */
export function neutralizeText(text: string): string {
  return text
    .replace(/\p{Surrogate}/gu, "\ufffd")
    .replace(MENTION_START, `$&${ZERO_WIDTH_SPACE}`);
}

/**
 * Escapes Markdown punctuation in a name or interpolated value.
 * @param text Text to render literally.
 * @returns Escaped text.
 */
export function escapeMarkdown(text: string): string {
  return text.replace(MARKDOWN_SPECIAL, "\\$&");
}

/**
 * Makes log text safe within a Discord code block.
 * @param text Raw log text.
 * @returns Log text without active mentions or nested fences.
 */
export function neutralizeCode(text: string): string {
  return neutralizeText(text).replace(CODE_FENCE, `$&${ZERO_WIDTH_SPACE}`);
}

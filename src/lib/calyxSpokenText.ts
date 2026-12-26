/**
 * What Calyx says aloud for a written reply.
 *
 * Every sentence of the reply is kept, uncertainty and "not reviewed" wording included.
 * Only what cannot be listened to is left out: links, chart/map/image blocks (a map block
 * holds coordinates) and markup. When something was left out, the listener is told where
 * it is.
 */
const MAX_CHUNK_CHARS = 200;
const LINK = /\s*(?:[—–-]\s*)?<?(?:https?:\/\/|www\.|(?:doi:\s*)?\b10\.\d{4,9}\/)[^\s<>)\]—–]+>?/gi;
// Named tags only: "shade is <half of full sun" is a statement, not markup.
const TAG = /<\/?(?:i|b|u|em|strong|sub|sup|p|br|span|h\d)(?:\s+[\w:-]+="[^"\n]*")*\s*\/?>/gi;

export function calyxSpokenText(content: string): string {
  let leftOutBlock = false;
  let leftOutLink = false;
  const text = content
    .replace(/```[\s\S]*?(?:```|(?![\s\S]))|^~~~[\s\S]*?(?:^~~~|(?![\s\S]))/gm, () => {
      leftOutBlock = true;
      return "\n";
    })
    .replace(/!?\[([^\]]*)\]\((?:[^()\s]|\([^()\s]*\))+\)/g, (_match, label: string) => {
      leftOutLink = true;
      return label;
    })
    .replace(LINK, (link) => {
      leftOutLink = true;
      return /[.,;:]$/.test(link) ? link.slice(-1) : "";
    })
    .replace(/\[(?:\.\.\.|…)\]/g, "Some sentences are left out here.")
    .replace(TAG, "")
    .replace(/^\s{0,3}(?:#{1,6}|[*+]|[->](?!\s*\d))\s+/gm, "")
    .replace(/(\*\*|__|`)/g, "")
    .replace(/(^|\s)[*_]([^*_\n]+)[*_](?=[\s.,;:!?)]|$)/g, "$1$2");
  const lines = text
    .split(/\n+/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .map((line) => (/[.?!:;\])]$/.test(line) ? line : `${line}.`));
  if (!lines.length && !leftOutBlock && !leftOutLink) return "";
  if (leftOutBlock) lines.push("There is also a figure on the screen.");
  if (leftOutLink) lines.push("The source links are on the screen.");
  return lines.join("\n");
}

/** Short utterances: a browser can cut a long one off part-way through the answer. */
export function splitForSpeech(text: string): string[] {
  const chunks: string[] = [];
  for (const line of text.split(/\n+/)) {
    for (const sentence of line.split(/(?<=[.?!])\s+(?=[A-Z[(])/)) {
      let rest = sentence.trim();
      while (rest.length > MAX_CHUNK_CHARS) {
        const head = rest.slice(0, MAX_CHUNK_CHARS);
        const comma = Math.max(head.lastIndexOf(", "), head.lastIndexOf("; "), head.lastIndexOf(": "));
        const space = head.lastIndexOf(" ");
        const cut = comma > MAX_CHUNK_CHARS / 2 ? comma + 1 : space > 0 ? space : MAX_CHUNK_CHARS;
        chunks.push(rest.slice(0, cut).trim());
        rest = rest.slice(cut).trim();
      }
      if (rest) chunks.push(rest);
    }
  }
  return chunks;
}

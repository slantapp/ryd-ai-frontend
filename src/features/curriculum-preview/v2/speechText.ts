import { toSpeech } from "@/utils/mathSpeech";

/**
 * Strip light markdown so TTS reads learning text naturally.
 * When `maths` is true, currency like `$1.50` is protected so it is not
 * mistaken for a `$…$` math island (which caused "one point five" for $1.50).
 */
export function stripMarkdownForSpeech(
  raw: string,
  maths = false,
): string {
  let s = raw;

  const moneyHold: string[] = [];
  if (maths) {
    s = s.replace(/\$\s*\d+(?:\.\d{1,2})?\b/g, (m) => {
      const i = moneyHold.length;
      moneyHold.push(m);
      return `\uE000${i}\uE001`;
    });
  }

  s = s
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\$([^$\n]+)\$/g, "$1")
    .replace(/^\s*[-*]\s+/gm, "")
    .replace(/^\s*\d+\.\s+/gm, "")
    .replace(/\n{2,}/g, ". ")
    .replace(/\n/g, " ")
    .replace(/\s+/g, " ")
    .replace(/\s+\./g, ".")
    .trim();

  if (moneyHold.length) {
    s = s.replace(/\uE000(\d+)\uE001/g, (_m, i: string) => moneyHold[Number(i)] ?? "");
  }

  return s;
}

/**
 * Prepare text for the avatar voice.
 * When `maths` is true, also run `toSpeech()` for symbols / fractions / emoji.
 */
export function prepareSpeechText(
  raw: string | undefined | null,
  maths = false,
): string {
  if (!raw) return "";
  const stripped = stripMarkdownForSpeech(raw, maths);
  return maths ? toSpeech(stripped) : stripped;
}

/** Join non-empty speech parts with a short pause-friendly separator. */
export function joinSpeechParts(
  parts: Array<string | undefined | null>,
  maths = false,
): string {
  return parts
    .map((p) => (p ? prepareSpeechText(p, maths) : ""))
    .filter(Boolean)
    .join(" ");
}

const TITLES = ["นางสาว", "ด.ช.", "ด.ญ.", "นาย", "นาง", "คุณ", "ครู"];
const LEADING_VOWELS = /^[เแโใไ]/;

/** First letter for the avatar: drops a title (ครู, คุณ, …) and a Thai leading vowel, so "ครูเอ ทดสอบ" → "อ". */
export function initialOf(name: string): string {
  let rest = name.trim();
  for (const title of TITLES) {
    if (rest.startsWith(title) && rest.length > title.length) {
      rest = rest.slice(title.length).trimStart();
      break;
    }
  }
  rest = rest.replace(LEADING_VOWELS, "");
  return Array.from(rest)[0]?.toUpperCase() ?? "?";
}

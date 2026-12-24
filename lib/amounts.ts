/**
 * Amounts stay as the person wrote them. The AI likes to tidy "4000" into
 * "$4000"; that invents a fact. We compare every number in the AI's text with
 * the source and put back the person's own way of writing it.
 */

const CURRENCY =
  "US\\$|A\\$|C\\$|[$€£¥₪₹₽₩₺₫฿]|(?:USD|EUR|GBP|ILS|NIS|JPY|CNY|AED|SAR)(?![\\p{L}])|dollars?|d[oó]lar(?:es)?|euros?|pounds?|shekels?|bucks|yen|pesos?|libras?|livres|" +
  'דולרים|דולר|שקלים|שקל|ש"ח|ש״ח|יורו|' +
  "دولارات|دولارًا|دولار|يورو|شيكل|ريالات|ريال|دراهم|درهم|جنيه|" +
  "美元|欧元|英镑|人民币|日元|元|块钱|块|ドル|ユーロ|ポンド|円";
const NUMBER = "\\d+(?:[.,٬'’\\u00a0\\u202f ]\\d{3}(?!\\d))*(?:[.,]\\d+)?(?:[kK](?![\\p{L}]))?";
const AMOUNT = new RegExp(`(?:(?:${CURRENCY})\\s?)?${NUMBER}(?:\\s?(?:${CURRENCY}))?`, "giu");
const NUMBER_ONLY = new RegExp(NUMBER, "u");

/** Arabic-Indic, Persian and full-width digits as 0-9 (one character each, so positions don't move). */
const latinDigits = (s: string) =>
  s
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0))
    .replace(/[０-９]/g, (d) => String(d.charCodeAt(0) - 0xff10));

type Amount = { value: number; phrase: string; at: number };

function amounts(text: string): Amount[] {
  const plain = latinDigits(text);
  return [...plain.matchAll(AMOUNT)].map((m) => {
    const digits = m[0].match(NUMBER_ONLY)![0];
    const thousands = /k$/i.test(digits) ? 1000 : 1;
    const grouped = digits.replace(/k$/i, "").replace(/[.,٬'’\u00a0\u202f ](?=\d{3}(?!\d))/g, "");
    return { value: Number(grouped.replace(",", ".")) * thousands, phrase: text.slice(m.index, m.index + m[0].length), at: m.index };
  });
}

/** `text` with every amount written exactly as in `source`, plus any number that isn't in `source` at all. */
/** A new sum of money is an invented fact; "30 minutes" or "7 pm" is just a suggestion. */
export const isMoney = (amount: string) => /[\p{Sc}%]/u.test(amount) || Number(amount.replace(/\D/g, "")) >= 100;

export function keepAmounts(source: string, text: string): { text: string; added: string[] } {
  const known = amounts(source);
  const added: string[] = [];
  let out = "";
  let from = 0;
  for (const a of amounts(text)) {
    const same = known.filter((k) => k.value === a.value);
    out += text.slice(from, a.at);
    if (same.length === 0) added.push(a.phrase);
    out += same.length === 0 || same.some((k) => k.phrase === a.phrase) ? a.phrase : same[0].phrase;
    from = a.at + a.phrase.length;
  }
  return { text: out + text.slice(from), added };
}

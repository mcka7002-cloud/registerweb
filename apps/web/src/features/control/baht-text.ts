/**
 * Thai amount in words for the receipt total, like Excel's BAHTTEXT: 2500 → "สองพันห้าร้อยบาทถ้วน",
 * 1234.5 → "หนึ่งพันสองร้อยสามสิบสี่บาทห้าสิบสตางค์". A number formatter (the Thai counterpart of
 * Intl.NumberFormat), so the number words live here rather than in messages/.
 */
const DIGITS = ["", "หนึ่ง", "สอง", "สาม", "สี่", "ห้า", "หก", "เจ็ด", "แปด", "เก้า"];
const PLACES = ["", "สิบ", "ร้อย", "พัน", "หมื่น", "แสน"];

/** Words for 0 < n < 1,000,000. `afterHigher`: a higher part (e.g. ล้าน) comes before, so a lone 1 reads เอ็ด. */
function belowMillion(n: number, afterHigher: boolean): string {
  const digits = String(n).split("").map(Number);
  let out = "";
  digits.forEach((d, i) => {
    const place = digits.length - 1 - i;
    if (d === 0) return;
    if (place === 1 && d === 1) out += "สิบ";
    else if (place === 1 && d === 2) out += "ยี่สิบ";
    else if (place === 0 && d === 1 && (n > 1 || afterHigher)) out += "เอ็ด";
    else out += DIGITS[d] + PLACES[place];
  });
  return out;
}

function integerWords(n: number, afterHigher = false): string {
  if (n === 0) return "";
  if (n < 1_000_000) return belowMillion(n, afterHigher);
  const millions = Math.floor(n / 1_000_000);
  const rest = n % 1_000_000;
  return `${integerWords(millions, afterHigher)}ล้าน${rest > 0 ? integerWords(rest, true) : ""}`;
}

export function bahtText(amount: number): string {
  const cents = Math.round(Math.abs(amount) * 100);
  const baht = Math.floor(cents / 100);
  const satang = cents % 100;
  const sign = amount < 0 && cents > 0 ? "ลบ" : "";
  if (baht === 0 && satang === 0) return "ศูนย์บาทถ้วน";
  const bahtPart = baht > 0 ? `${integerWords(baht)}บาท` : "";
  const satangPart = satang > 0 ? `${integerWords(satang)}สตางค์` : "ถ้วน";
  return sign + bahtPart + satangPart;
}

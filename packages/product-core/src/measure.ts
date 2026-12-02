export type Unit = "mm" | "in";

const MM_SCALE = 10_000;
const INCH = 254_000;

export const mm = (value: number) => Math.round(value * MM_SCALE);

export function parseMeasure(raw: string, unit: Unit): number | null {
  const text = raw.trim().replaceAll(",", ".");
  const fraction = unit === "in" && /^(?:(\d+)\s+)?(\d+)\/(2|4|8|16)$/.exec(text);
  if (fraction) {
    const value = Number(fraction[1] ?? 0) * INCH + Number(fraction[2]) * INCH / Number(fraction[3]);
    return Number.isSafeInteger(value) ? value : null;
  }
  if (!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(text)) return null;
  const value = Math.round(Number(text) * (unit === "mm" ? MM_SCALE : INCH));
  return Number.isSafeInteger(value) ? value : null;
}

export function formatMeasure(value: number, unit: Unit): string {
  if (unit === "mm") return String(value / MM_SCALE);
  const sixteenths = value / (INCH / 16);
  if (!Number.isInteger(sixteenths)) return String(Number((value / INCH).toFixed(8)));
  const whole = Math.floor(sixteenths / 16);
  const numerator = sixteenths % 16;
  if (!numerator) return String(whole);
  let divisor = 1;
  while (numerator % (divisor * 2) === 0) divisor *= 2;
  return `${whole ? `${whole} ` : ""}${numerator / divisor}/${16 / divisor}`;
}

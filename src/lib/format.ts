const pad = (n: number) => String(n).padStart(2, "0");

/** SSRP_Screenshot_[Date]_[Time] → SSRP_Screenshot_20261202_214500 */
export function defaultFileName(d = new Date()): string {
  const date = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
  const time = `${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
  return `SSRP_Screenshot_${date}_${time}`;
}

/** Removes characters that are illegal in file names and any extension the user typed. */
export function sanitizeFileName(name: string, fallback: string): string {
  const cleaned = name
    .replace(/\.(png|jpe?g|webp)$/i, "")
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_")
    .trim()
    .replace(/^\.+/, "");
  return cleaned || fallback;
}

export const EXT: Record<string, string> = { png: "png", jpeg: "jpg", webp: "webp" };
export const MIME: Record<string, string> = { png: "image/png", jpeg: "image/jpeg", webp: "image/webp" };

export function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

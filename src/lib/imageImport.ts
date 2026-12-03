export const ALLOWED_MIME = ["image/png", "image/jpeg", "image/webp"] as const;
export const ALLOWED_EXT = [".png", ".jpg", ".jpeg", ".webp"] as const;

export type SniffedType = "image/png" | "image/jpeg" | "image/webp" | null;

/** Detect the real image type from the first bytes, independent of the file name / declared MIME. */
export function sniffImageType(b: Uint8Array): SniffedType {
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (
    b.length >= 12 &&
    b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 &&
    b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50
  )
    return "image/webp";
  return null;
}

export function hasAllowedExtension(name: string): boolean {
  const lower = name.toLowerCase();
  return ALLOWED_EXT.some((e) => lower.endsWith(e));
}

export interface ValidationResult {
  ok: boolean;
  error?: string;
  mime?: SniffedType;
}

/** Validates extension (when a name exists), declared MIME and magic bytes. */
export async function validateImageFile(file: File): Promise<ValidationResult> {
  const named = file.name && file.name !== "image.png" ? file.name : "";
  if (named && !hasAllowedExtension(named)) {
    return { ok: false, error: `"${file.name}" is not allowed. Use PNG, JPG/JPEG or WEBP.` };
  }
  if (file.type && !(ALLOWED_MIME as readonly string[]).includes(file.type)) {
    return { ok: false, error: `File type ${file.type} is not allowed. Use PNG, JPG/JPEG or WEBP.` };
  }
  const head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const mime = sniffImageType(head);
  if (!mime) return { ok: false, error: "The file content is not a valid PNG, JPG or WEBP image." };
  return { ok: true, mime };
}

import { randomUUID } from "crypto";
import { mkdir, unlink, writeFile } from "fs/promises";
import path from "path";
import { ValidationError } from "@/lib/errors";

/**
 * Upload policy.
 *
 * We never trust the browser-supplied `File.type` or the filename extension:
 * both are attacker-controlled. Instead we sniff the magic bytes, derive the
 * extension from what the bytes actually are, and only then store the file.
 * SVG is deliberately not on the allowlist — it can carry script and would be
 * served from our own origin.
 */
export type UploadKind = "image" | "video" | "document";

export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

type Signature = {
  contentType: string;
  ext: string;
  kind: UploadKind;
  matches: (buffer: Buffer) => boolean;
};

const ascii = (value: string) => Array.from(Buffer.from(value, "latin1"));

const startsWith = (bytes: number[]) => (buffer: Buffer) =>
  buffer.length >= bytes.length &&
  bytes.every((byte, index) => buffer[index] === byte);

const SIGNATURES: Signature[] = [
  {
    contentType: "image/jpeg",
    ext: "jpg",
    kind: "image",
    matches: startsWith([0xff, 0xd8, 0xff]),
  },
  {
    contentType: "image/png",
    ext: "png",
    kind: "image",
    matches: startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  },
  {
    contentType: "image/gif",
    ext: "gif",
    kind: "image",
    matches: (buffer) =>
      buffer.length >= 6 && buffer.toString("latin1", 0, 4) === "GIF8",
  },
  {
    contentType: "image/webp",
    ext: "webp",
    kind: "image",
    matches: (buffer) =>
      buffer.length >= 12 &&
      buffer.toString("latin1", 0, 4) === "RIFF" &&
      buffer.toString("latin1", 8, 12) === "WEBP",
  },
  {
    contentType: "application/pdf",
    ext: "pdf",
    kind: "document",
    matches: startsWith(ascii("%PDF")),
  },
  {
    // MP4 / MOV / M4V all carry an ISO base media "ftyp" box.
    contentType: "video/mp4",
    ext: "mp4",
    kind: "video",
    matches: (buffer) =>
      buffer.length >= 12 && buffer.toString("latin1", 4, 8) === "ftyp",
  },
  {
    contentType: "video/webm",
    ext: "webm",
    kind: "video",
    matches: startsWith([0x1a, 0x45, 0xdf, 0xa3]),
  },
];

const DEFAULT_ALLOWED: UploadKind[] = ["image", "video"];

export type ValidatedUpload = {
  buffer: Buffer;
  contentType: string;
  ext: string;
  kind: UploadKind;
};

export function detectFileType(buffer: Buffer): Signature | null {
  return SIGNATURES.find((signature) => signature.matches(buffer)) ?? null;
}

function buildValidated(buffer: Buffer, allowed: UploadKind[]): ValidatedUpload {
  const signature = detectFileType(buffer);
  if (!signature) {
    throw new ValidationError(
      "Unsupported file type. Upload a JPEG, PNG, WebP, GIF, MP4, WebM or PDF.",
    );
  }
  if (!allowed.includes(signature.kind)) {
    throw new ValidationError("That file type isn't allowed here.");
  }
  return {
    buffer,
    contentType: signature.contentType,
    ext: signature.ext,
    kind: signature.kind,
  };
}

export async function validateUploadAsync(
  file: File,
  options: { allow?: UploadKind[] } = {},
): Promise<ValidatedUpload> {
  const allowed = options.allow ?? DEFAULT_ALLOWED;

  if (file.size === 0) {
    throw new ValidationError("The selected file is empty.");
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new ValidationError(
      `File must be under ${MAX_UPLOAD_BYTES / 1024 / 1024} MB.`,
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  return buildValidated(buffer, allowed);
}

/**
 * Persist a validated upload.
 *
 * - Production: Vercel Blob (set BLOB_READ_WRITE_TOKEN).
 * - Development: local disk under public/uploads.
 *
 * The returned URL is public, so callers are unchanged.
 */
export async function saveUpload(
  file: File,
  options: { allow?: UploadKind[] } = {},
): Promise<string> {
  const { buffer, contentType, ext } = await validateUploadAsync(file, options);
  const fileName = `${randomUUID()}.${ext}`;

  if (process.env.BLOB_READ_WRITE_TOKEN) {
    const { put } = await import("@vercel/blob");
    const blob = await put(`uploads/${fileName}`, buffer, {
      access: "public",
      contentType,
    });
    return blob.url;
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "BLOB_READ_WRITE_TOKEN is not set. Configure Vercel Blob (or another image host) before uploading in production.",
    );
  }

  const dir = path.join(process.cwd(), "public", "uploads");
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, fileName), buffer);

  return `/uploads/${fileName}`;
}

/**
 * Best-effort removal of a previously stored upload. Used when a gallery item
 * is deleted so storage does not accumulate orphaned files.
 */
export async function deleteUpload(url: string): Promise<void> {
  try {
    if (url.startsWith("/uploads/")) {
      const filePath = path.join(process.cwd(), "public", url);
      await unlink(filePath);
      return;
    }

    if (process.env.BLOB_READ_WRITE_TOKEN && /^https?:\/\//.test(url)) {
      const { del } = await import("@vercel/blob");
      await del(url);
    }
  } catch {
    // Deleting is best-effort: a missing file or network hiccup must not fail
    // the user's action.
  }
}

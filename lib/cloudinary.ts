import crypto from "crypto";
import { v2 as cloudinary, UploadApiResponse } from "cloudinary";

const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();

export const isCloudinaryConfigured = Boolean(cloudName && apiKey && apiSecret);

if (isCloudinaryConfigured) {
  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
    secure: true,
  });
}

export const ARTICLES_CLOUDINARY_FOLDER = "trip-banyuwangi/articles";
export const REFUND_PROOFS_CLOUDINARY_FOLDER = "trip-banyuwangi/refund-proofs";
export const ALLOWED_IMAGE_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const MAX_IMAGE_FILE_SIZE_BYTES = 8 * 1024 * 1024; // 8 MB
export const MAX_REFUND_PROOF_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

/**
 * Validasi ketat bahwa URL bukti transfer refund adalah HTTPS Cloudinary
 * dan berasal dari folder khusus `trip-banyuwangi/refund-proofs`.
 */
export function isValidRefundProofCloudinaryUrl(urlString: string): {
  valid: boolean;
  error?: string;
} {
  if (!urlString || typeof urlString !== "string") {
    return { valid: false, error: "URL bukti transfer wajib diisi." };
  }

  let parsed: URL;
  try {
    parsed = new URL(urlString.trim());
  } catch {
    return { valid: false, error: "Format URL bukti transfer tidak valid." };
  }

  if (parsed.protocol !== "https:") {
    return {
      valid: false,
      error: "URL bukti transfer harus menggunakan protokol HTTPS.",
    };
  }

  if (parsed.hostname.toLowerCase() !== "res.cloudinary.com") {
    return {
      valid: false,
      error: "URL bukti transfer harus berasal dari domain resmi Cloudinary (res.cloudinary.com).",
    };
  }

  let decodedPathname: string;
  try {
    decodedPathname = decodeURIComponent(parsed.pathname);
  } catch {
    return { valid: false, error: "Path URL bukti transfer tidak valid." };
  }

  if (decodedPathname.includes("\\")) {
    return { valid: false, error: "Path URL bukti transfer tidak valid." };
  }

  const segments = decodedPathname.split("/").filter(Boolean);
  if (segments.some((seg) => seg === "." || seg === "..")) {
    return { valid: false, error: "Path URL bukti transfer tidak diizinkan." };
  }

  // Format Cloudinary image upload path:
  // /<cloud_name>/image/upload/[optional transforms or version]/trip-banyuwangi/refund-proofs/<file>
  if (segments.length < 6) {
    return {
      valid: false,
      error: `URL bukti transfer harus berada di dalam folder ${REFUND_PROOFS_CLOUDINARY_FOLDER}.`,
    };
  }

  const cloudNameSegment = segments[0];
  if (!/^[a-zA-Z0-9_-]+$/.test(cloudNameSegment)) {
    return { valid: false, error: "Cloud name pada URL Cloudinary tidak valid." };
  }

  const configuredCloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  if (configuredCloudName && cloudNameSegment !== configuredCloudName) {
    return {
      valid: false,
      error: "Cloud name pada URL Cloudinary tidak sesuai dengan konfigurasi server.",
    };
  }

  if (segments[1] !== "image" || segments[2] !== "upload") {
    return {
      valid: false,
      error: "URL bukti transfer harus merupakan aset gambar Cloudinary (/image/upload/).",
    };
  }

  const expectedFolderSegments = REFUND_PROOFS_CLOUDINARY_FOLDER.split("/");
  const folderStartIndex = segments.indexOf(expectedFolderSegments[0]);
  if (
    folderStartIndex === -1 ||
    folderStartIndex < 3 ||
    segments[folderStartIndex + 1] !== expectedFolderSegments[1]
  ) {
    return {
      valid: false,
      error: `URL bukti transfer harus berasal dari folder Cloudinary ${REFUND_PROOFS_CLOUDINARY_FOLDER}.`,
    };
  }

  // Pastikan masih ada segmen nama file di belakang folder refund-proofs
  const fileSegments = segments.slice(folderStartIndex + expectedFolderSegments.length);
  if (fileSegments.length === 0 || fileSegments.some((s) => !s.trim())) {
    return {
      valid: false,
      error: "URL bukti transfer harus mengarah ke berkas gambar yang valid.",
    };
  }

  return { valid: true };
}

export interface CloudinaryUploadResult {
  secureUrl: string;
  publicId: string;
  width: number;
  height: number;
  format: string;
  bytes: number;
}

/**
 * Validasi magic bytes (tanda tangan biner file) untuk mencegah pemalsuan ekstensi/MIME type.
 */
export function validateImageMagicBytes(buffer: Buffer): { valid: boolean; detectedType?: string } {
  if (buffer.length < 12) {
    return { valid: false };
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { valid: true, detectedType: "image/jpeg" };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { valid: true, detectedType: "image/png" };
  }

  // WebP: RIFF .... WEBP
  const riff = buffer.subarray(0, 4).toString("ascii");
  const webp = buffer.subarray(8, 12).toString("ascii");
  if (riff === "RIFF" && webp === "WEBP") {
    return { valid: true, detectedType: "image/webp" };
  }

  return { valid: false };
}

/**
 * Mengunggah gambar cover atau gambar konten artikel ke Cloudinary.
 */
export async function uploadArticleImage(
  buffer: Buffer,
  filenamePrefix = "article-img",
  subfolder = ARTICLES_CLOUDINARY_FOLDER
): Promise<CloudinaryUploadResult> {
  if (!isCloudinaryConfigured) {
    throw new Error(
      "CLOUDINARY_NOT_CONFIGURED: Kredensial Cloudinary belum diatur di environment variables (CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET)."
    );
  }

  if (buffer.length > MAX_IMAGE_FILE_SIZE_BYTES) {
    throw new Error(`Ukuran file melebihi batas maksimum 8MB (${Math.round(buffer.length / 1024 / 1024)}MB).`);
  }

  const { valid } = validateImageMagicBytes(buffer);
  if (!valid) {
    throw new Error("Format file gambar tidak valid. Hanya file biner JPEG, PNG, dan WebP yang diizinkan.");
  }

  const cleanPrefix = filenamePrefix.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 50) || "img";
  const uniqueName = `${cleanPrefix}-${Date.now()}`;

  return new Promise<CloudinaryUploadResult>((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        folder: subfolder,
        public_id: uniqueName,
        resource_type: "image",
        overwrite: false,
        transformation: [
          { quality: "auto:good", fetch_format: "auto" },
        ],
      },
      (error, result?: UploadApiResponse) => {
        if (error || !result) {
          reject(new Error(error?.message || "Upload gambar ke Cloudinary gagal."));
          return;
        }

        resolve({
          secureUrl: result.secure_url,
          publicId: result.public_id,
          width: result.width,
          height: result.height,
          format: result.format,
          bytes: result.bytes,
        });
      }
    );

    uploadStream.end(buffer);
  });
}

/**
 * Mengunggah gambar bukti transfer disbursement refund ke Cloudinary.
 * Folder khusus: trip-banyuwangi/refund-proofs
 * Maksimum ukuran: 5 MB
 * Format: JPEG, PNG, WebP (divalidasi dengan magic bytes)
 */
export async function uploadRefundProofImage(
  buffer: Buffer,
  filenamePrefix = "refund-proof",
  subfolder = REFUND_PROOFS_CLOUDINARY_FOLDER
): Promise<CloudinaryUploadResult> {
  if (!isCloudinaryConfigured) {
    throw new Error(
      "CLOUDINARY_NOT_CONFIGURED: Kredensial Cloudinary belum diatur di environment variables (CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET)."
    );
  }

  if (buffer.length === 0) {
    throw new Error("File gambar bukti transfer tidak boleh kosong (0 bytes).");
  }

  if (buffer.length > MAX_REFUND_PROOF_FILE_SIZE_BYTES) {
    throw new Error(
      `Ukuran file bukti transfer melebihi batas maksimum 5MB (${(buffer.length / 1024 / 1024).toFixed(2)}MB).`
    );
  }

  const { valid } = validateImageMagicBytes(buffer);
  if (!valid) {
    throw new Error("Format file gambar tidak valid. Hanya file biner JPEG, PNG, dan WebP yang diizinkan.");
  }

  const cleanPrefix = filenamePrefix.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 30) || "refund-proof";
  const randomSuffix = crypto.randomBytes(12).toString("hex");
  const uniqueName = `${cleanPrefix}-${Date.now()}-${randomSuffix}`;

  return new Promise<CloudinaryUploadResult>((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        folder: subfolder,
        public_id: uniqueName,
        resource_type: "image",
        overwrite: false,
        transformation: [
          { quality: "auto:good", fetch_format: "auto" },
        ],
      },
      (error, result?: UploadApiResponse) => {
        if (error || !result) {
          reject(new Error(error?.message || "Upload bukti transfer ke Cloudinary gagal."));
          return;
        }

        resolve({
          secureUrl: result.secure_url,
          publicId: result.public_id,
          width: result.width,
          height: result.height,
          format: result.format,
          bytes: result.bytes,
        });
      }
    );

    uploadStream.end(buffer);
  });
}

/**
 * Menghapus gambar dari Cloudinary berdasarkan publicId dengan validasi folder aman.
 */
export async function deleteCloudinaryImage(publicId?: string | null): Promise<{ success: boolean; result?: string }> {
  if (!publicId || !isCloudinaryConfigured) {
    return { success: false, result: "Skipped: no publicId or Cloudinary not configured" };
  }

  // Keamanan: Cegah penghapusan folder selain folder artikel Trip Banyuwangi
  const trimmed = publicId.trim();
  if (!trimmed.startsWith("trip-banyuwangi/articles/")) {
    console.warn(`[Cloudinary Security] Menolak menghapus aset di luar namespace: ${trimmed}`);
    return { success: false, result: "Rejected: publicId outside allowed namespace" };
  }

  try {
    const res = await cloudinary.uploader.destroy(trimmed, {
      resource_type: "image",
      invalidate: true,
    });
    return { success: res.result === "ok", result: res.result };
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    console.error("[Cloudinary Delete Error]:", err);
    return { success: false, result: errorMsg };
  }
}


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
export const ALLOWED_IMAGE_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const MAX_IMAGE_FILE_SIZE_BYTES = 8 * 1024 * 1024; // 8 MB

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


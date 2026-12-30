import { v2 as cloudinary, type UploadApiResponse } from 'cloudinary';
import { env } from '../config/env';
import { badRequest, serviceUnavailable } from './errors';

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

let configured = false;
function ensureConfigured(): void {
  if (!env.cloudinaryEnabled) {
    throw serviceUnavailable(
      'Image uploads require Cloudinary credentials. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET, or add an image by URL.',
      'UPLOAD_NOT_CONFIGURED',
    );
  }
  if (!configured) {
    cloudinary.config({
      cloud_name: env.CLOUDINARY_CLOUD_NAME,
      api_key: env.CLOUDINARY_API_KEY,
      api_secret: env.CLOUDINARY_API_SECRET,
      secure: true,
    });
    configured = true;
  }
}

/** Validates the real file signature (magic bytes), not only the client-supplied MIME type. */
export function detectImageMime(buffer: Buffer): (typeof ALLOWED_IMAGE_TYPES)[number] | null {
  if (buffer.length < 12) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47 && buffer[4] === 0x0d && buffer[5] === 0x0a) {
    return 'image/png';
  }
  if (buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP') {
    return 'image/webp';
  }
  return null;
}

export function assertValidImage(buffer: Buffer): (typeof ALLOWED_IMAGE_TYPES)[number] {
  if (!buffer || buffer.length === 0) throw badRequest('No image file provided', undefined, 'INVALID_IMAGE');
  if (buffer.length > MAX_IMAGE_BYTES) throw badRequest('Image must be 5MB or smaller', undefined, 'IMAGE_TOO_LARGE');
  const mime = detectImageMime(buffer);
  if (!mime) throw badRequest('Only JPEG, PNG or WebP images are allowed', undefined, 'INVALID_IMAGE_TYPE');
  return mime;
}

export async function uploadImage(buffer: Buffer, folder: string): Promise<{ url: string; publicId: string }> {
  assertValidImage(buffer);
  ensureConfigured();
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { folder: `luxestay/${folder}`, resource_type: 'image', transformation: [{ quality: 'auto', fetch_format: 'auto' }] },
      (error, result?: UploadApiResponse) => {
        if (error || !result) {
          reject(serviceUnavailable('Image upload failed. Please try again.', 'UPLOAD_FAILED'));
          return;
        }
        resolve({ url: result.secure_url, publicId: result.public_id });
      },
    );
    stream.end(buffer);
  });
}

export async function deleteImage(publicId: string): Promise<void> {
  if (!env.cloudinaryEnabled) return;
  ensureConfigured();
  try {
    await cloudinary.uploader.destroy(publicId);
  } catch (error) {
    console.error('[cloudinary] failed to delete image', error);
  }
}

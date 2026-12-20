import sharp from 'sharp';
import { z } from 'zod';

export const MAX_ENCODED_IMAGE_CHARS = 6_000_000;
export const MAX_DECODED_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB
export const MAX_IMAGE_WIDTH = 4096;
export const MAX_IMAGE_HEIGHT = 4096;
export const MAX_IMAGE_PIXELS = 16_000_000; // 16 MP decompression-bomb guard
export const REENCODED_MAX_DIMENSION = 2048;

export const MAX_ENCODED_AUDIO_CHARS = 6_000_000;
export const MAX_DECODED_AUDIO_BYTES = 4 * 1024 * 1024; // 4 MB
export const MIN_DECODED_AUDIO_BYTES = 16;

export const ALLOWED_AUDIO_MIME_TYPES = new Set([
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/flac',
  'audio/aac',
]);

export class MediaValidationError extends Error {
  constructor(
    message: string,
    public statusCode: number = 400
  ) {
    super(message);
    this.name = 'MediaValidationError';
  }
}

// ============================================================================
// PER-ENDPOINT ZOD REQUEST SCHEMAS
// ============================================================================

export const SpeechRequestSchema = z
  .object({
    text: z
      .string()
      .trim()
      .min(1, 'Text is required for speech synthesis.')
      .max(1500, 'Text must be 1,500 characters or fewer.'),
  })
  .strict();

export const TranscribeRequestSchema = z
  .object({
    audio: z
      .string()
      .trim()
      .min(1, 'Audio data is required for transcription.')
      .max(MAX_ENCODED_AUDIO_CHARS, 'Audio payload exceeds maximum allowed size.'),
    mimeType: z.string().trim().max(100).optional(),
  })
  .strict();

export const TitleRequestSchema = z
  .object({
    message: z.string().trim().max(2000, 'Message is too long.').default(''),
    image: z.string().max(MAX_ENCODED_IMAGE_CHARS).optional(),
  })
  .strict()
  .refine((data) => data.message.length > 0 || Boolean(data.image && data.image.trim().length > 0), {
    message: 'Message or image is required to generate a thread title.',
  });

const ChatHistoryPartSchema = z
  .object({
    text: z.string().max(4000, 'History message part is too long.'),
  })
  .strict();

const ChatHistoryItemSchema = z
  .object({
    role: z.enum(['user', 'model']),
    parts: z.array(ChatHistoryPartSchema).min(1).max(4),
  })
  .strict();

export const ChatRequestSchema = z
  .object({
    message: z.string().max(5000, 'Message must be 5,000 characters or fewer.').default(''),
    history: z.array(ChatHistoryItemSchema).max(20, 'Chat history cannot exceed 20 turns.').default([]),
    gardenContext: z.string().max(5000, 'Garden context must be 5,000 characters or fewer.').default(''),
    image: z.string().max(MAX_ENCODED_IMAGE_CHARS).optional(),
    isVoiceActive: z.boolean().optional(),
  })
  .strict()
  .refine((data) => data.message.trim().length > 0 || Boolean(data.image && data.image.trim().length > 0), {
    message: 'Message or image is required.',
  });

export const ImageAnalysisRequestSchema = z
  .object({
    image: z
      .string()
      .trim()
      .min(1, 'Image data is required.')
      .max(MAX_ENCODED_IMAGE_CHARS, 'Image payload exceeds maximum allowed size.'),
  })
  .strict();

export const GuestScanRequestSchema = z
  .object({
    image: z
      .string()
      .trim()
      .min(1, 'Image data is required for analysis.')
      .max(MAX_ENCODED_IMAGE_CHARS, 'Image payload exceeds maximum allowed size.'),
    mimeType: z.string().trim().max(100).optional(),
    contextNotes: z.string().trim().max(500).optional(),
  })
  .strict();

// ============================================================================
// STRICT BASE64 & MAGIC-BYTE VALIDATORS
// ============================================================================

export function decodeBase64Strict(input: string, maxDecodedBytes: number): Buffer {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new MediaValidationError('Empty media payload.', 400);
  }

  let base64Part = trimmed;
  if (trimmed.startsWith('data:')) {
    const commaIdx = trimmed.indexOf(',');
    if (commaIdx === -1) {
      throw new MediaValidationError('Malformed data URL.', 400);
    }
    const header = trimmed.slice(0, commaIdx);
    if (!/;base64$/i.test(header)) {
      throw new MediaValidationError('Media data URL must be base64-encoded.', 400);
    }
    base64Part = trimmed.slice(commaIdx + 1);
  }

  const normalized = base64Part.replace(/\s+/g, '');
  if (
    !normalized ||
    normalized.length % 4 !== 0 ||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(normalized)
  ) {
    throw new MediaValidationError('Invalid base64 encoding.', 400);
  }

  const buffer = Buffer.from(normalized, 'base64');
  if (buffer.length === 0) {
    throw new MediaValidationError('Decoded media payload is empty.', 400);
  }
  if (buffer.length > maxDecodedBytes) {
    throw new MediaValidationError(
      `Decoded media exceeds maximum allowed size of ${Math.round(maxDecodedBytes / (1024 * 1024))} MB.`,
      413
    );
  }

  return buffer;
}

export type SupportedImageFormat = 'jpeg' | 'png' | 'webp' | 'gif';

export function detectImageSignature(buf: Buffer): SupportedImageFormat | null {
  if (buf.length < 12) return null;

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'jpeg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'png';
  }
  // WebP: RIFF....WEBP
  if (
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'webp';
  }
  // GIF87a / GIF89a
  const gifHeader = buf.toString('ascii', 0, 6);
  if (gifHeader === 'GIF87a' || gifHeader === 'GIF89a') {
    return 'gif';
  }

  return null;
}

export interface SanitizedImageResult {
  base64: string;
  mimeType: 'image/jpeg';
  width: number;
  height: number;
  byteLength: number;
}

/**
 * Strictly validates Base64, magic-byte file signature, dimensions, and pixel count,
 * then re-encodes to a clean JPEG via `sharp` (stripping EXIF/metadata and polyglots).
 */
export async function validateAndSanitizeImage(rawImage: string): Promise<SanitizedImageResult> {
  if (rawImage.length > MAX_ENCODED_IMAGE_CHARS) {
    throw new MediaValidationError('Image payload exceeds maximum allowed size.', 413);
  }

  const decoded = decodeBase64Strict(rawImage, MAX_DECODED_IMAGE_BYTES);
  const signature = detectImageSignature(decoded);
  if (!signature) {
    throw new MediaValidationError(
      'Unsupported or malformed image format. Please upload a valid JPEG, PNG, WebP, or GIF image.',
      400
    );
  }

  try {
    const pipeline = sharp(decoded, {
      limitInputPixels: MAX_IMAGE_PIXELS,
      failOn: 'error',
    });

    const meta = await pipeline.metadata();
    const width = meta.width ?? 0;
    const height = meta.height ?? 0;

    if (width <= 0 || height <= 0) {
      throw new MediaValidationError('Invalid image dimensions.', 400);
    }
    if (width > MAX_IMAGE_WIDTH || height > MAX_IMAGE_HEIGHT || width * height > MAX_IMAGE_PIXELS) {
      throw new MediaValidationError(
        `Image dimensions exceed maximum allowed limits (${MAX_IMAGE_WIDTH}x${MAX_IMAGE_HEIGHT}, 16 MP).`,
        400
      );
    }

    const reencoded = await pipeline
      .rotate() // Apply EXIF orientation before stripping metadata
      .resize({
        width: REENCODED_MAX_DIMENSION,
        height: REENCODED_MAX_DIMENSION,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .jpeg({ quality: 88, mozjpeg: true })
      .toBuffer({ resolveWithObject: true });

    return {
      base64: reencoded.data.toString('base64'),
      mimeType: 'image/jpeg',
      width: reencoded.info.width,
      height: reencoded.info.height,
      byteLength: reencoded.data.length,
    };
  } catch (err) {
    if (err instanceof MediaValidationError) {
      throw err;
    }
    throw new MediaValidationError(
      'Malformed or corrupted image file. Please upload a clearer JPEG or PNG photo.',
      400
    );
  }
}

export interface ValidatedAudioResult {
  base64: string;
  mimeType: string;
  byteLength: number;
}

/**
 * Validates audio MIME type against an explicit allowlist and enforces strict
 * Base64 decoding and decoded byte-size limits.
 */
export function validateAudioPayload(
  rawAudio: string,
  rawMimeType = 'audio/webm'
): ValidatedAudioResult {
  if (rawAudio.length > MAX_ENCODED_AUDIO_CHARS) {
    throw new MediaValidationError('Audio payload exceeds maximum allowed size.', 413);
  }

  const normalizedMime = rawMimeType.split(';')[0].trim().toLowerCase() || 'audio/webm';
  if (!ALLOWED_AUDIO_MIME_TYPES.has(normalizedMime)) {
    throw new MediaValidationError(
      `Unsupported audio MIME type "${normalizedMime}".`,
      400
    );
  }

  const decoded = decodeBase64Strict(rawAudio, MAX_DECODED_AUDIO_BYTES);
  if (decoded.length < MIN_DECODED_AUDIO_BYTES) {
    throw new MediaValidationError('Audio recording is too short or empty.', 400);
  }

  return {
    base64: decoded.toString('base64'),
    mimeType: normalizedMime,
    byteLength: decoded.length,
  };
}

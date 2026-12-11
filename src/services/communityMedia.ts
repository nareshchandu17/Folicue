import { ref, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage';
import { auth, storage } from './firebase';
import { compressImage } from '../utils/imageCompressor';

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

const MAX_RAW_SIZE_BYTES = 15 * 1024 * 1024;
const MAX_UPLOAD_SIZE_BYTES = 5 * 1024 * 1024;

export interface UploadedCommunityMedia {
  url: string;
  storagePath: string;
}

function getExtensionForMime(mimeType: string): string {
  switch (mimeType) {
    case 'image/png':
      return 'png';
    case 'image/webp':
      return 'webp';
    case 'image/gif':
      return 'gif';
    default:
      return 'jpg';
  }
}

async function verifyImageDimensions(file: File): Promise<{ width: number; height: number }> {
  return await new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const width = img.naturalWidth || img.width;
      const height = img.naturalHeight || img.height;
      URL.revokeObjectURL(objectUrl);
      if (width < 16 || height < 16) {
        reject(new Error('Image dimensions are too small (minimum 16x16 pixels).'));
        return;
      }
      if (width > 10000 || height > 10000) {
        reject(new Error('Image dimensions exceed maximum supported size (10000x10000).'));
        return;
      }
      resolve({ width, height });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Invalid or corrupted image file.'));
    };
    img.src = objectUrl;
  });
}

export async function validateCommunityImageFile(file: File): Promise<void> {
  if (!ALLOWED_MIME_TYPES.has(file.type)) {
    throw new Error('Unsupported image type. Please upload a JPG, PNG, WebP, or GIF image.');
  }
  if (file.size <= 0) {
    throw new Error('Selected file is empty.');
  }
  if (file.size > MAX_RAW_SIZE_BYTES) {
    throw new Error('Image file exceeds the 15 MB maximum upload limit.');
  }
  await verifyImageDimensions(file);
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [header, base64] = dataUrl.split(',');
  const mimeMatch = header.match(/data:([^;]+);base64/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

export async function uploadCommunityImage(
  file: File,
  scope: 'posts' | 'comments' | 'tips'
): Promise<UploadedCommunityMedia> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('You must be signed in to upload community images.');
  }
  if (!user.emailVerified) {
    throw new Error('Email verification is required to upload images.');
  }

  await validateCommunityImageFile(file);

  let uploadBlob: Blob = file;
  let contentType = file.type;

  // Compress non-GIF images client-side before uploading to Storage
  if (file.type !== 'image/gif') {
    try {
      const compressed = await compressImage(file, {
        maxDimension: scope === 'comments' ? 1200 : 1600,
        targetMaxSizeBytes: 500 * 1024,
        initialQuality: 0.82,
      });
      uploadBlob = dataUrlToBlob(compressed.base64);
      contentType = uploadBlob.type || 'image/jpeg';
    } catch {
      // Fallback to original file if within upload limit
    }
  }

  if (uploadBlob.size > MAX_UPLOAD_SIZE_BYTES) {
    throw new Error('Compressed image still exceeds the 5 MB Storage upload limit.');
  }

  const ext = getExtensionForMime(contentType);
  const assetId =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

  const storagePath = `community/${user.uid}/${scope}/${assetId}.${ext}`;
  const storageRef = ref(storage, storagePath);

  await uploadBytes(storageRef, uploadBlob, {
    contentType,
    cacheControl: 'public,max-age=31536000',
  });

  const url = await getDownloadURL(storageRef);
  return { url, storagePath };
}

export async function deleteCommunityMedia(storagePath?: string | null): Promise<void> {
  if (!storagePath || !auth.currentUser) return;
  try {
    const storageRef = ref(storage, storagePath);
    await deleteObject(storageRef);
  } catch {
    // Non-fatal cleanup
  }
}

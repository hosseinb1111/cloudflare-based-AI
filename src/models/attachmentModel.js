export const MAX_IMAGES_PER_MESSAGE = 6;

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export const ALLOWED_IMAGE_MIME_TYPES = ['image/png', 'image/jpeg', 'image/jpg', 'image/gif', 'image/webp'];

export const DATA_URL_RE = /^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/;

export function validateImages(images) {
  if (!Array.isArray(images)) return { ok: false, error: 'Invalid image payload.' };
  if (images.length > MAX_IMAGES_PER_MESSAGE) {
    return { ok: false, error: `Too many images attached (max ${MAX_IMAGES_PER_MESSAGE} per message).` };
  }
  for (const img of images) {
    if (typeof img !== 'string') return { ok: false, error: 'Malformed image attachment.' };
    if (isAttachmentRef(img)) continue;
    const match = img.match(DATA_URL_RE);
    if (!match) return { ok: false, error: 'Only base64 image data URLs are accepted.' };
    const [, mime, b64] = match;
    if (!ALLOWED_IMAGE_MIME_TYPES.includes(mime.toLowerCase())) {
      return { ok: false, error: `Unsupported image type: ${mime}.` };
    }
    const padding = (b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0);
    const approxBytes = (b64.length * 3) / 4 - padding;
    if (approxBytes > MAX_IMAGE_BYTES) {
      return { ok: false, error: `Image too large (max ${(MAX_IMAGE_BYTES / (1024 * 1024)).toFixed(0)}MB per image).` };
    }
    if (approxBytes <= 0) return { ok: false, error: 'Empty or malformed image attachment.' };
  }
  return { ok: true };
}

export const ATTACHMENT_URL_PREFIX = '/api/attachments/';

export function isAttachmentRef(src) {
  return typeof src === 'string' && src.startsWith(ATTACHMENT_URL_PREFIX);
}

export function attachmentR2Key(username, conversationId, attachmentId) {
  return `${username}/${conversationId}/${attachmentId}`;
}

export function base64ToBytes(b64) {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function bytesToBase64(bytes) {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export async function storeImageAttachment(env, username, conversationId, dataUrl) {
  if (!env.ATTACHMENTS) return null;
  const match = typeof dataUrl === 'string' && dataUrl.match(DATA_URL_RE);
  if (!match) return null;
  const [, mime, b64] = match;
  try {
    const bytes = base64ToBytes(b64);
    const attachmentId = crypto.randomUUID();
    await env.ATTACHMENTS.put(attachmentR2Key(username, conversationId, attachmentId), bytes, {
      httpMetadata: { contentType: mime },
    });
    return `${ATTACHMENT_URL_PREFIX}${attachmentId}?conversationId=${encodeURIComponent(conversationId)}`;
  } catch (err) {
    console.error('Attachment store error:', err);
    return null;
  }
}

export async function resolveImageForModel(env, username, imgSrc) {
  if (!isAttachmentRef(imgSrc)) return imgSrc;
  if (!env.ATTACHMENTS) return null;
  try {
    const parsed = new URL(imgSrc, 'https://internal.local');
    const attachmentId = parsed.pathname.slice(ATTACHMENT_URL_PREFIX.length);
    const conversationId = parsed.searchParams.get('conversationId');
    if (!attachmentId || !conversationId) return null;
    const obj = await env.ATTACHMENTS.get(attachmentR2Key(username, conversationId, attachmentId));
    if (!obj) return null;
    const bytes = new Uint8Array(await obj.arrayBuffer());
    const mime = (obj.httpMetadata && obj.httpMetadata.contentType) || 'image/png';
    return `data:${mime};base64,${bytesToBase64(bytes)}`;
  } catch (err) {
    console.error('Attachment resolve error:', err);
    return null;
  }
}

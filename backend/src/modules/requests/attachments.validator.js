const { createError } = require('../../middleware/errorMiddleware');

const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_ATTACHMENT_BYTES = 750 * 1024; // 750 KB decoded per image
const MAX_ATTACHMENTS_PER_RECORD = 3;

function hasValidMagicBytes(mimeType, buffer) {
  if (!buffer || buffer.length < 12) return false;
  if (mimeType === 'image/jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === 'image/png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a
    );
  }
  if (mimeType === 'image/webp') {
    return (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

/**
 * Validates optional image attachment payloads strictly on MIME type, magic bytes,
 * decoded byte size, and count.
 */
function validateAttachments(attachments) {
  if (!attachments || attachments.length === 0) return [];
  if (!Array.isArray(attachments)) {
    throw createError(400, 'Attachments must be an array');
  }
  if (attachments.length > MAX_ATTACHMENTS_PER_RECORD) {
    throw createError(400, `You can upload at most ${MAX_ATTACHMENTS_PER_RECORD} images`);
  }

  return attachments.map((item, idx) => {
    if (!item || typeof item !== 'object') {
      throw createError(400, `Attachment #${idx + 1} is invalid`);
    }

    const fileName = String(item.fileName || `image-${idx + 1}.jpg`)
      .trim()
      .replace(/[^\w.\- ]/g, '_')
      .slice(0, 120);
    const dataUrl = String(item.dataUrl || '');

    const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
    if (!match) {
      throw createError(400, `Attachment "${fileName}" must be a valid JPEG, PNG, or WebP image`);
    }

    const mimeType = match[1];
    if (!ALLOWED_MIME_TYPES.includes(mimeType)) {
      throw createError(400, `Unsupported file type: ${mimeType}`);
    }

    const buffer = Buffer.from(match[2], 'base64');
    if (buffer.length === 0 || buffer.length > MAX_ATTACHMENT_BYTES) {
      throw createError(
        400,
        `Attachment "${fileName}" exceeds the maximum size of ${Math.round(MAX_ATTACHMENT_BYTES / 1024)} KB`
      );
    }

    if (!hasValidMagicBytes(mimeType, buffer)) {
      throw createError(400, `Attachment "${fileName}" file content does not match ${mimeType}`);
    }

    return {
      fileName,
      mimeType,
      sizeBytes: buffer.length,
      dataUrl,
    };
  });
}

module.exports = {
  validateAttachments,
  ALLOWED_MIME_TYPES,
  MAX_ATTACHMENT_BYTES,
  MAX_ATTACHMENTS_PER_RECORD,
};

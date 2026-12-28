'use strict';

// Only a single small photo of the invoking user in their own private chat.
// No URLs supplied by users, no external image host, no storage, and no logs.
const MAX_BYTES = 1024 * 1024;
const MAX_SIDE = 640;
const ORIGIN = 'https://api.telegram.org';

function ownChat(ctx) {
  return ctx?.chat?.type === 'private' && ctx?.from?.is_bot === false
    && Number.isSafeInteger(ctx.from.id) && ctx.from.id > 0 && ctx.chat.id === ctx.from.id;
}

function imageDimensions(data) {
  if (!Buffer.isBuffer(data) || data.length < 24 || data.length > MAX_BYTES) return null;
  if (data.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))
      && data.toString('ascii', 12, 16) === 'IHDR') {
    return { width: data.readUInt32BE(16), height: data.readUInt32BE(20) };
  }
  if (data[0] !== 0xff || data[1] !== 0xd8) return null;
  // Inspect JPEG frame dimensions before decoding, rather than trusting a
  // Content-Type or attempting to allocate an unbounded image.
  const sof = new Set([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf]);
  let i = 2;
  while (i + 3 < data.length) {
    if (data[i++] !== 0xff) return null;
    while (i < data.length && data[i] === 0xff) i++;
    const marker = data[i++];
    if (marker === 0xd9 || marker === 0xda) return null;
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (i + 2 > data.length) return null;
    const length = data.readUInt16BE(i);
    if (length < 2 || i + length > data.length) return null;
    if (sof.has(marker)) {
      if (length < 7) return null;
      return { width: data.readUInt16BE(i + 5), height: data.readUInt16BE(i + 3) };
    }
    i += length;
  }
  return null;
}

function boundedImage(data) {
  const size = imageDimensions(data);
  return !!size && size.width > 0 && size.height > 0
    && size.width <= MAX_SIDE && size.height <= MAX_SIDE;
}

function choosePhoto(result) {
  const sizes = Array.isArray(result?.photos?.[0]) ? result.photos[0] : [];
  return sizes.filter(size => typeof size?.file_id === 'string' && size.file_id
    && Number.isSafeInteger(size.width) && Number.isSafeInteger(size.height)
    && size.width > 0 && size.height > 0 && size.width <= MAX_SIDE && size.height <= MAX_SIDE
    && (size.file_size === undefined || (Number.isSafeInteger(size.file_size)
      && size.file_size > 0 && size.file_size <= MAX_BYTES)))
    .sort((a,b) => b.width*b.height - a.width*a.height)[0] || null;
}

function fileDownloadUrl(token, filePath) {
  // Telegram's documented file URL needs the bot's token as a path part.
  // Accept only the token of this bot API instance and a relative returned
  // path with ordinary filename segments, not a URL or navigation path.
  if (typeof token !== 'string' || !/^\d{1,20}:[A-Za-z0-9_-]{20,100}$/.test(token)) return null;
  if (typeof filePath !== 'string' || !filePath || filePath.length > 256) return null;
  const segments = filePath.split('/');
  if (segments.some(s => !/^[A-Za-z0-9_.-]+$/.test(s) || s === '.' || s === '..')) return null;
  return new URL('/file/bot' + token + '/' + segments.join('/'), ORIGIN);
}

async function boundedBody(response) {
  if (!response?.ok || !response.body?.getReader) {
    try { await response?.body?.cancel(); } catch {}
    return null;
  }
  const declared = response.headers?.get?.('content-length');
  if (declared !== null && declared !== undefined) {
    const length = Number(declared);
    if (!Number.isSafeInteger(length) || length < 1 || length > MAX_BYTES) {
      try { await response.body.cancel(); } catch {}
      return null;
    }
  }
  const reader = response.body.getReader();
  const chunks = [];
  let length = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (!(value instanceof Uint8Array)) return null;
      length += value.byteLength;
      if (length > MAX_BYTES) return null;
      chunks.push(Buffer.from(value));
    }
    const data = Buffer.concat(chunks, length);
    return boundedImage(data) ? data : null;
  } finally {
    try { await reader.cancel(); } catch {}
    reader.releaseLock();
  }
}

async function getOwnAvatar(ctx, { fetchImpl = globalThis.fetch } = {}) {
  if (!ownChat(ctx) || typeof fetchImpl !== 'function') return null;
  try {
    if (typeof ctx.api?.getUserProfilePhotos !== 'function' || typeof ctx.api?.getFile !== 'function'
      || typeof ctx.api.token !== 'string' || !/^\d{1,20}:[A-Za-z0-9_-]{20,100}$/.test(ctx.api.token)) return null;
    const timeout = AbortSignal.timeout(3500);
    const photos = await ctx.api.getUserProfilePhotos(ctx.from.id, { limit: 1 }, timeout);
    const size = choosePhoto(photos);
    if (!size) return null;
    const file = await ctx.api.getFile(size.file_id, timeout);
    if (file?.file_size !== undefined && (!Number.isSafeInteger(file.file_size)
      || file.file_size < 1 || file.file_size > MAX_BYTES)) return null;
    const url = fileDownloadUrl(ctx.api.token, file?.file_path);
    if (!url || url.origin !== ORIGIN) return null;
    const response = await fetchImpl(url, {
      method: 'GET', redirect: 'error', cache: 'no-store', credentials: 'omit',
      referrerPolicy: 'no-referrer', signal: timeout,
    });
    return await boundedBody(response);
  } catch {
    // Some users or bots cannot access a visible profile photo. Initials are
    // the normal fallback; never report a token, URL, file path, or raw error.
    return null;
  }
}

module.exports = { getOwnAvatar, boundedImage };

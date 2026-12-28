import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';

function hmacSha256(key, data, encoding) {
  const h = crypto.createHmac('sha256', key).update(data);
  return encoding ? h.digest(encoding) : h.digest();
}

function sha256Hex(data) {
  return crypto.createHash('sha256').update(data).digest('hex');
}

async function uploadToCloudinary(file, kind) {
  const { cloudName, apiKey, apiSecret } = env.cloudinary;
  const timestamp = Math.floor(Date.now() / 1000);
  const folder = 'veylo';
  const paramsToSign = `folder=${folder}&timestamp=${timestamp}${apiSecret}`;
  const signature = crypto.createHash('sha1').update(paramsToSign).digest('hex');

  const resourceType = kind === 'video' ? 'video' : kind === 'image' ? 'image' : 'raw';
  const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/${resourceType}/upload`;

  const fileBuffer = await fs.readFile(file.path);
  const form = new FormData();
  form.append('file', new Blob([fileBuffer], { type: file.mimetype }), file.originalname || file.filename);
  form.append('api_key', apiKey);
  form.append('timestamp', String(timestamp));
  form.append('folder', folder);
  form.append('signature', signature);

  const res = await fetch(endpoint, {
    method: 'POST',
    body: form,
    signal: AbortSignal.timeout(30000),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Cloudinary upload failed (${res.status}): ${errText.slice(0, 200)}`);
  }

  const data = await res.json();
  await fs.unlink(file.path).catch(() => {});

  const secureUrl = data.secure_url || data.url;
  const thumbnailUrl =
    kind === 'video'
      ? secureUrl.replace(/\.[^.]+$/, '.jpg')
      : kind === 'image'
        ? secureUrl
        : null;

  return {
    provider: 'cloudinary',
    kind,
    url: secureUrl,
    mimeType: file.mimetype,
    size: file.size,
    originalName: file.originalname,
    processingStatus: 'ready',
    thumbnailUrl,
  };
}

async function uploadToS3(file, kind) {
  const { endpoint, region, bucket, accessKeyId, secretAccessKey, publicBaseUrl } = env.s3;
  const objectKey = `uploads/${path.basename(file.filename)}`;
  const normalizedEndpoint = endpoint.replace(/\/$/, '');
  const targetUrl = new URL(`${normalizedEndpoint}/${encodeURIComponent(bucket)}/${objectKey}`);

  const fileBuffer = await fs.readFile(file.path);
  const payloadHash = sha256Hex(fileBuffer);
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const service = 's3';

  const canonicalHeaders =
    `content-type:${file.mimetype}\n` +
    `host:${targetUrl.host}\n` +
    `x-amz-content-sha256:${payloadHash}\n` +
    `x-amz-date:${amzDate}\n`;
  const signedHeaders = 'content-type;host;x-amz-content-sha256;x-amz-date';

  const canonicalRequest = [
    'PUT',
    targetUrl.pathname,
    '',
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const kDate = hmacSha256(`AWS4${secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, service);
  const kSigning = hmacSha256(kService, 'aws4_request');
  const signature = hmacSha256(kSigning, stringToSign, 'hex');

  const authorization =
    `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${credentialScope}, ` +
    `SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const res = await fetch(targetUrl.toString(), {
    method: 'PUT',
    headers: {
      'Content-Type': file.mimetype,
      'x-amz-content-sha256': payloadHash,
      'x-amz-date': amzDate,
      Authorization: authorization,
    },
    body: fileBuffer,
    signal: AbortSignal.timeout(30000),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`S3 upload failed (${res.status}): ${errText.slice(0, 200)}`);
  }

  await fs.unlink(file.path).catch(() => {});

  const publicUrl = publicBaseUrl
    ? `${publicBaseUrl.replace(/\/$/, '')}/${objectKey}`
    : targetUrl.toString();

  return {
    provider: 's3',
    kind,
    url: publicUrl,
    mimeType: file.mimetype,
    size: file.size,
    originalName: file.originalname,
    processingStatus: kind === 'video' ? 'queued' : 'ready',
    thumbnailUrl: kind === 'image' ? publicUrl : null,
  };
}

export const mediaService = {
  async processUpload(file) {
    if (!file) return null;
    const isVideo = file.mimetype.startsWith('video/');
    const isAudio = file.mimetype.startsWith('audio/');
    const isImage = file.mimetype.startsWith('image/');
    const kind = isVideo ? 'video' : isAudio ? 'audio' : isImage ? 'image' : 'file';

    const cloudinaryReady = Boolean(
      env.storageProvider === 'cloudinary' &&
        env.cloudinary.cloudName &&
        env.cloudinary.apiKey &&
        env.cloudinary.apiSecret
    );
    const s3Ready = Boolean(
      env.storageProvider === 's3' &&
        env.s3.endpoint &&
        env.s3.bucket &&
        env.s3.accessKeyId &&
        env.s3.secretAccessKey
    );

    if (cloudinaryReady) {
      return uploadToCloudinary(file, kind);
    }

    if (s3Ready) {
      return uploadToS3(file, kind);
    }

    if (env.storageProvider !== 'local') {
      logger.warn(
        { requestedProvider: env.storageProvider },
        'Cloud storage credentials missing; falling back to local /uploads storage'
      );
    }

    const publicUrl = `/uploads/${path.basename(file.filename)}`;
    return {
      provider: 'local',
      kind,
      url: publicUrl,
      mimeType: file.mimetype,
      size: file.size,
      originalName: file.originalname,
      processingStatus: isVideo ? 'queued' : 'ready',
      thumbnailUrl: isImage ? publicUrl : null,
    };
  },
};

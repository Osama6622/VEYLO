import { execFile } from 'child_process';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { promisify } from 'util';
import { Queue, Worker } from 'bullmq';
import { createBullMQConnection, getRedisClient } from '../config/redis.js';
import { logger } from '../config/logger.js';
import { Reel, PostMedia } from '../models/index.js';

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const UPLOADS_DIR = path.resolve(__dirname, '../../uploads');

let mediaQueue = null;
let mediaWorker = null;
let queueConnection = null;
let workerConnection = null;
let cachedFfmpegAvailable = null;

export async function checkFfmpegAvailable() {
  if (cachedFfmpegAvailable !== null) return cachedFfmpegAvailable;
  try {
    await execFileAsync('ffmpeg', ['-version'], { timeout: 3000 });
    cachedFfmpegAvailable = true;
  } catch {
    cachedFfmpegAvailable = false;
  }
  return cachedFfmpegAvailable;
}

async function createPosterSvgFallback(absThumbSvgPath) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360">
  <defs>
    <linearGradient id="veyloGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#4F46E5"/>
      <stop offset="50%" stop-color="#7C3AED"/>
      <stop offset="100%" stop-color="#2563EB"/>
    </linearGradient>
  </defs>
  <rect width="640" height="360" fill="url(#veyloGrad)"/>
  <circle cx="320" cy="180" r="44" fill="rgba(255,255,255,0.22)"/>
  <polygon points="306,158 306,202 346,180" fill="#FFFFFF"/>
</svg>`;
  await fs.writeFile(absThumbSvgPath, svg, 'utf8');
}

async function ensureVideoThumbnail(localMediaUrl) {
  if (!localMediaUrl || !localMediaUrl.startsWith('/uploads/')) return null;
  const filename = path.basename(localMediaUrl);
  const absVideoPath = path.join(UPLOADS_DIR, filename);
  const base = filename.replace(/\.[^.]+$/, '');

  try {
    await fs.access(absVideoPath);
  } catch {
    return null;
  }

  const hasFfmpeg = await checkFfmpegAvailable();
  if (hasFfmpeg) {
    const thumbFile = `${base}-thumb.jpg`;
    const absThumbPath = path.join(UPLOADS_DIR, thumbFile);
    try {
      await execFileAsync(
        'ffmpeg',
        ['-y', '-ss', '0.5', '-i', absVideoPath, '-frames:v', '1', '-q:v', '3', absThumbPath],
        { timeout: 15000 }
      );
      return `/uploads/${thumbFile}`;
    } catch (err) {
      logger.warn({ filename, err: err.message }, 'ffmpeg thumbnail extraction failed; using SVG poster');
    }
  }

  const svgFile = `${base}-thumb.svg`;
  const absSvgPath = path.join(UPLOADS_DIR, svgFile);
  await createPosterSvgFallback(absSvgPath);
  return `/uploads/${svgFile}`;
}

export async function processMediaJob(data) {
  const { entityType, entityId } = data;

  if (entityType === 'reel') {
    const reel = await Reel.findById(entityId);
    if (!reel) return;
    const updates = { processingStatus: 'ready' };
    if (!reel.coverUrl && reel.videoUrl?.startsWith('/uploads/')) {
      const thumbUrl = await ensureVideoThumbnail(reel.videoUrl);
      if (thumbUrl) updates.coverUrl = thumbUrl;
    }
    await Reel.findByIdAndUpdate(entityId, updates);
  } else if (entityType === 'post_media') {
    const media = await PostMedia.findById(entityId);
    if (!media) return;
    const updates = { processingStatus: 'ready' };
    if (media.kind === 'video' && !media.thumbnailUrl && media.url?.startsWith('/uploads/')) {
      const thumbUrl = await ensureVideoThumbnail(media.url);
      if (thumbUrl) updates.thumbnailUrl = thumbUrl;
    }
    await PostMedia.findByIdAndUpdate(entityId, updates);
  }

  logger.info({ entityType, entityId }, 'Media background processing completed');
}

export function initMediaQueue() {
  if (!getRedisClient()) {
    logger.info('BullMQ media queue running in async in-process mode (no Redis)');
    return;
  }

  queueConnection = createBullMQConnection();
  workerConnection = createBullMQConnection();

  mediaQueue = new Queue('veylo-media-processing', { connection: queueConnection });
  mediaWorker = new Worker(
    'veylo-media-processing',
    async (job) => {
      await processMediaJob(job.data);
    },
    { connection: workerConnection }
  );
  mediaWorker.on('failed', (job, err) => {
    logger.error({ jobId: job?.id, err }, 'Media processing job failed');
  });
  logger.info('BullMQ media queue connected to Redis');
}

export async function closeMediaQueue() {
  if (mediaWorker) {
    await mediaWorker.close().catch(() => {});
    mediaWorker = null;
  }
  if (mediaQueue) {
    await mediaQueue.close().catch(() => {});
    mediaQueue = null;
  }
  if (workerConnection) {
    await workerConnection.quit().catch(() => workerConnection.disconnect());
    workerConnection = null;
  }
  if (queueConnection) {
    await queueConnection.quit().catch(() => queueConnection.disconnect());
    queueConnection = null;
  }
}

export async function enqueueMediaProcessing(payload) {
  if (mediaQueue) {
    await mediaQueue.add('transcode-and-thumb', payload, {
      attempts: 3,
      backoff: { type: 'exponential', delay: 2000 },
    });
    return { queued: true, driver: 'bullmq' };
  }

  // Non-blocking async fallback when Redis is absent in local dev
  setTimeout(() => {
    processMediaJob(payload).catch(() => {});
  }, 50);
  return { queued: true, driver: 'in-process' };
}

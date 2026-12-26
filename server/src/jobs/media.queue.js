import { Queue, Worker } from 'bullmq';
import { getRedisClient } from '../config/redis.js';
import { logger } from '../config/logger.js';
import { Reel, PostMedia } from '../models/index.js';

let mediaQueue = null;
let mediaWorker = null;

async function processMediaJob(data) {
  const { entityType, entityId } = data;
  if (entityType === 'reel') {
    await Reel.findByIdAndUpdate(entityId, { processingStatus: 'ready' });
  } else if (entityType === 'post_media') {
    await PostMedia.findByIdAndUpdate(entityId, { processingStatus: 'ready' });
  }
  logger.info({ entityType, entityId }, 'Media background processing completed');
}

export function initMediaQueue() {
  const connection = getRedisClient();
  if (!connection) {
    logger.info('BullMQ media queue running in async in-process mode (no Redis)');
    return;
  }

  mediaQueue = new Queue('veylo-media-processing', { connection });
  mediaWorker = new Worker(
    'veylo-media-processing',
    async (job) => {
      await processMediaJob(job.data);
    },
    { connection }
  );
  mediaWorker.on('failed', (job, err) => {
    logger.error({ jobId: job?.id, err }, 'Media processing job failed');
  });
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

import path from 'path';
import { env } from '../config/env.js';

export const mediaService = {
  async processUpload(file) {
    if (!file) return null;
    const isVideo = file.mimetype.startsWith('video/');
    const isAudio = file.mimetype.startsWith('audio/');
    const isImage = file.mimetype.startsWith('image/');

    const kind = isVideo ? 'video' : isAudio ? 'audio' : isImage ? 'image' : 'file';

    // In production with Cloudinary/S3 configured, upload stream to cloud storage here
    const publicUrl = `/uploads/${path.basename(file.filename)}`;

    return {
      provider: env.storageProvider,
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

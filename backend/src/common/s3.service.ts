import { Injectable, BadRequestException } from '@nestjs/common';
import { S3Client, PutObjectCommand, GetObjectCommand, HeadObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

@Injectable()
export class S3Service {
  private readonly s3: S3Client;
  private readonly bucket: string;
  private readonly ttlSeconds: number;

  constructor() {
    this.bucket = process.env.S3_BUCKET || 'challenge-room-videos';
    this.ttlSeconds = Number(process.env.S3_SIGNED_URL_TTL_SECONDS || 300);
    this.s3 = new S3Client({
      region: process.env.S3_REGION || 'us-east-1',
      endpoint: process.env.S3_ENDPOINT || undefined,
      forcePathStyle: Boolean(process.env.S3_ENDPOINT),
      credentials: { accessKeyId: process.env.S3_ACCESS_KEY || '', secretAccessKey: process.env.S3_SECRET_KEY || '' },
    });
  }

  async createUploadPresignedUrl(storageKey: string, mimeType: string, maxBytes: number) {
    if (!['video/mp4', 'video/quicktime', 'video/webm'].includes(mimeType)) {
      throw new BadRequestException('Unsupported video format');
    }
    const command = new PutObjectCommand({ Bucket: this.bucket, Key: storageKey, ContentType: mimeType, ContentLength: maxBytes });
    const uploadUrl = await getSignedUrl(this.s3, command, { expiresIn: 180 });
    return { uploadUrl, storageKey, expiresIn: 180 };
  }

  async createSignedViewUrl(storageKey: string): Promise<string> {
    const command = new GetObjectCommand({ Bucket: this.bucket, Key: storageKey, ResponseContentDisposition: 'inline' });
    return getSignedUrl(this.s3, command, { expiresIn: this.ttlSeconds });
  }

  async verifyObjectExists(storageKey: string): Promise<{ exists: boolean; sizeBytes: number }> {
    try {
      const head = await this.s3.send(new HeadObjectCommand({ Bucket: this.bucket, Key: storageKey }));
      const size = Number(head.ContentLength || 0);
      return { exists: size > 1024, sizeBytes: size };
    } catch {
      return { exists: false, sizeBytes: 0 };
    }
  }

  async deleteVideo(storageKey: string): Promise<void> {
    await this.s3.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: storageKey }));
  }
}

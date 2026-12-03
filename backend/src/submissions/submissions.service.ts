import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PlayerRoundStatus } from '@prisma/client';
import { PrismaService } from '../common/prisma.service';
import { S3Service } from '../common/s3.service';
import { MatchEngineService } from '../match/match-engine.service';
import { RoomsGateway } from '../rooms/rooms.gateway';

@Injectable()
export class SubmissionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly s3: S3Service,
    private readonly matchEngine: MatchEngineService,
    private readonly roomsGateway: RoomsGateway,
  ) {}

  async requestUploadUrl(userId: string, roundId: string, mimeType: string, fileSizeBytes: number) {
    if (fileSizeBytes > 50 * 1024 * 1024) throw new BadRequestException('Video exceeds 50MB');
    const round = await this.prisma.round.findUnique({ where: { id: roundId }, include: { match: { include: { room: { include: { players: true } } } } } });
    if (!round) throw new NotFoundException('Round not found');
    if (new Date() > round.deadlineAt) throw new ForbiddenException('Round deadline passed');
    if (!round.match.room.players.some((p) => p.userId === userId && !p.isEliminated)) throw new ForbiddenException('Not active');

    const storageKey = `matches/${round.matchId}/round-${round.roundNumber}/${userId}-${Date.now()}.mp4`;
    return this.s3.createUploadPresignedUrl(storageKey, mimeType, fileSizeBytes);
  }

  async confirmUpload(userId: string, dto: { idempotencyKey: string; roundId: string; storageKey: string; durationSeconds: number; checksumSha256: string }) {
    const dup = await this.prisma.submission.findUnique({ where: { idempotencyKey: dto.idempotencyKey } });
    if (dup) return dup;

    const round = await this.prisma.round.findUnique({ where: { id: dto.roundId }, include: { match: { include: { room: { include: { players: true } } } } } });
    if (!round) throw new NotFoundException('Round not found');
    if (round.completedAt || new Date() > round.deadlineAt) throw new ForbiddenException('Round closed');
    if (!round.match.room.players.some((p) => p.userId === userId && !p.isEliminated)) throw new ForbiddenException('Not active');

    const verification = await this.s3.verifyObjectExists(dto.storageKey);
    if (!verification.exists) throw new BadRequestException('Video upload not verified on storage server');

    const retainUntil = new Date(Date.now() + Number(process.env.VIDEO_RETENTION_HOURS || 24) * 3600 * 1000);
    const submission = await this.prisma.submission.upsert({
      where: { roundId_userId: { roundId: dto.roundId, userId } },
      update: { storageKey: dto.storageKey, durationSeconds: dto.durationSeconds, fileSizeBytes: verification.sizeBytes, checksumSha256: dto.checksumSha256, serverVerified: true, status: PlayerRoundStatus.SUBMITTED, retainUntil },
      create: { idempotencyKey: dto.idempotencyKey, roundId: dto.roundId, userId, storageKey: dto.storageKey, durationSeconds: dto.durationSeconds, fileSizeBytes: verification.sizeBytes, checksumSha256: dto.checksumSha256, serverVerified: true, status: PlayerRoundStatus.SUBMITTED, retainUntil },
    });

    this.roomsGateway.emitSubmissionReceived(round.match.roomId, { roundId: round.id, userId, status: 'VIDEO_SUBMITTED', submittedAt: submission.submittedAt.toISOString() });
    await this.matchEngine.checkEarlyRoundCompletion(round.id);
    return submission;
  }

  async getRoundGallery(requesterId: string, roundId: string) {
    const round = await this.prisma.round.findUnique({
      where: { id: roundId },
      include: { match: { include: { room: { include: { players: true } } } }, submissions: { where: { serverVerified: true }, include: { user: { select: { id: true, username: true, avatarUrl: true, allowRoomPeerView: true } }, evaluation: true } } },
    });
    if (!round) throw new NotFoundException('Round not found');
    if (!round.match.room.players.some((p) => p.userId === requesterId)) throw new ForbiddenException('Access denied');

    if (!round.completedAt && round.submissions.length < round.activePlayersCount && new Date() < round.deadlineAt) {
      throw new ForbiddenException('Videos remain hidden until recording phase ends');
    }

    return Promise.all(round.submissions.map(async (sub) => {
      const canView = sub.userId === requesterId || sub.user.allowRoomPeerView;
      return {
        submissionId: sub.id, userId: sub.userId, username: sub.user.username, avatarUrl: sub.user.avatarUrl,
        status: sub.status, evaluation: sub.evaluation,
        playbackUrl: canView ? await this.s3.createSignedViewUrl(sub.storageKey) : null,
        privacyRestricted: !canView,
      };
    }));
  }
}

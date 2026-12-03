import { Injectable, Logger } from '@nestjs/common';
import { PlayerRoundStatus, RoomStatus } from '@prisma/client';
import { PrismaService } from '../common/prisma.service';
import { RedisService } from '../common/redis.service';
import { S3Service } from '../common/s3.service';
import { AiEngineService } from '../ai/ai-engine.service';
import { RetentionAndRewardsService } from '../common/retention-and-rewards.service';

@Injectable()
export class MatchEngineService {
  private readonly logger = new Logger(MatchEngineService.name);
  private eventPublisher?: (roomId: string, event: string, payload: any) => void;

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly s3: S3Service,
    private readonly aiEngine: AiEngineService,
    private readonly rewardsService: RetentionAndRewardsService,
  ) {}

  registerBroadcaster(fn: (roomId: string, event: string, payload: any) => void) {
    this.eventPublisher = fn;
  }

  private broadcast(roomId: string, event: string, payload: any) {
    if (this.eventPublisher) this.eventPublisher(roomId, event, payload);
  }

  async triggerRoomCountdown(roomId: string) {
    if (!(await this.redis.acquireLock(`room:countdown:${roomId}`, 10000))) return;
    const room = await this.prisma.room.findUnique({ where: { id: roomId }, include: { players: true } });
    if (!room || room.status !== RoomStatus.WAITING) return;
    if (room.players.length !== 5 || !room.players.every((p) => p.isReady)) return;

    await this.prisma.room.update({ where: { id: roomId }, data: { status: RoomStatus.STARTING } });
    this.broadcast(roomId, 'room:countdown', { seconds: 5 });

    setTimeout(() => {
      this.startMatch(roomId).catch((err) => this.logger.error(err.message));
    }, 5000);
  }

  async startMatch(roomId: string) {
    if (!(await this.redis.acquireLock(`match:start:${roomId}`, 15000))) return;
    const existing = await this.prisma.match.findUnique({ where: { roomId } });
    if (existing) return existing;

    const match = await this.prisma.$transaction(async (tx) => {
      await tx.room.update({ where: { id: roomId }, data: { status: RoomStatus.IN_PROGRESS } });
      return tx.match.create({ data: { roomId, status: RoomStatus.IN_PROGRESS, currentRound: 1 } });
    });

    this.broadcast(roomId, 'match:started', { matchId: match.id });
    await this.startNextRound(match.id, 1, false);
    return match;
  }

  async startNextRound(matchId: string, roundNumber: number, isRescueRound = false) {
    const match = await this.prisma.match.findUnique({
      where: { id: matchId },
      include: { room: { include: { players: true } }, rounds: true },
    });
    if (!match) return;

    const activePlayers = match.room.players.filter((p) => !p.isEliminated);
    const challenge = await this.aiEngine.getOrGenerateChallengeForRound(
      roundNumber,
      match.rounds.map((r) => r.challengeId),
      isRescueRound,
    );

    const totalSeconds = challenge.executionSeconds + challenge.recordingSeconds + 15;
    const startsAt = new Date();
    const deadlineAt = new Date(startsAt.getTime() + totalSeconds * 1000);

    const round = await this.prisma.$transaction(async (tx) => {
      await tx.match.update({ where: { id: matchId }, data: { currentRound: roundNumber } });
      return tx.round.create({
        data: { matchId, roundNumber, isRescueRound, challengeId: challenge.id, activePlayersCount: activePlayers.length, startsAt, deadlineAt },
        include: { challenge: true },
      });
    });

    this.broadcast(match.roomId, 'round:started', {
      roundId: round.id, roundNumber: round.roundNumber, isRescueRound,
      activePlayersCount: activePlayers.length, startsAt: startsAt.toISOString(), deadlineAt: deadlineAt.toISOString(),
      challenge,
    });

    setTimeout(() => {
      this.processRoundDeadline(round.id).catch((e) => this.logger.error(e.message));
    }, totalSeconds * 1000 + 500);

    return round;
  }

  async checkEarlyRoundCompletion(roundId: string) {
    const round = await this.prisma.round.findUnique({
      where: { id: roundId },
      include: { submissions: { where: { serverVerified: true } }, match: { include: { room: { include: { players: true } } } } },
    });
    if (!round || round.completedAt) return;
    const activePlayers = round.match.room.players.filter((p) => !p.isEliminated);
    if (round.submissions.length >= activePlayers.length) {
      await this.processRoundDeadline(roundId);
    }
  }

  async processRoundDeadline(roundId: string) {
    if (!(await this.redis.acquireLock(`round:finalize:${roundId}`, 30000))) return;
    const round = await this.prisma.round.findUnique({
      where: { id: roundId },
      include: { challenge: true, submissions: { include: { evaluation: true } }, match: { include: { room: { include: { players: true } } } } },
    });
    if (!round || round.completedAt) return;

    this.broadcast(round.match.roomId, 'round:evaluating', { roundId, roundNumber: round.roundNumber });

    for (const sub of round.submissions) {
      if (!sub.evaluation) {
        const signedUrl = await this.s3.createSignedViewUrl(sub.storageKey);
        await this.aiEngine.evaluateSubmission({ submissionId: sub.id, videoSignedUrl: signedUrl, durationSeconds: sub.durationSeconds, challenge: round.challenge });
      }
    }

    const evaluatedSubs = await this.prisma.submission.findMany({ where: { roundId }, include: { evaluation: true } });
    const underReview = evaluatedSubs.filter((s) => s.status === PlayerRoundStatus.UNDER_REVIEW);
    if (underReview.length > 0) {
      this.broadcast(round.match.roomId, 'round:under_review', { roundId, pendingSubmissions: underReview });
      return;
    }

    await this.finalizeRoundOutcomes(round.id);
  }

  async finalizeRoundOutcomes(roundId: string) {
    const round = await this.prisma.round.findUnique({
      where: { id: roundId },
      include: { submissions: { include: { evaluation: true } }, match: { include: { room: { include: { players: true } } } } },
    });
    if (!round || round.completedAt) return;

    const roomId = round.match.roomId;
    const activePlayers = round.match.room.players.filter((p) => !p.isEliminated);
    const passedUserIds: string[] = [];
    const failedPlayers: { userId: string; code: string; reasonAr: string; reasonEn: string }[] = [];

    for (const player of activePlayers) {
      const sub = round.submissions.find((s) => s.userId === player.userId && s.serverVerified);
      if (!sub) {
        failedPlayers.push({ userId: player.userId, code: 'NOT_SUBMITTED', reasonAr: 'لم يتم إرسال فيديو صالح قبل انتهاء المهلة.', reasonEn: 'Did not submit a valid video before deadline.' });
      } else if (sub.status === PlayerRoundStatus.PASSED) {
        passedUserIds.push(player.userId);
      } else {
        failedPlayers.push({ userId: player.userId, code: 'FAILED_CRITERIA', reasonAr: sub.evaluation?.reasonAr || 'لم يستوفِ شروط التحدي.', reasonEn: sub.evaluation?.reasonEn || 'Did not meet challenge criteria.' });
      }
    }

    if (passedUserIds.length === 0) {
      await this.prisma.round.update({ where: { id: roundId }, data: { completedAt: new Date() } });
      this.broadcast(roomId, 'round:rescue_triggered', { roundNumber: round.roundNumber });
      await this.startNextRound(round.matchId, round.roundNumber + 1, true);
      return;
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.round.update({ where: { id: roundId }, data: { completedAt: new Date() } });
      for (const fp of failedPlayers) {
        await tx.roomPlayer.update({ where: { roomId_userId: { roomId, userId: fp.userId } }, data: { isEliminated: true, eliminatedAtRound: round.roundNumber } });
        await tx.elimination.create({ data: { matchId: round.matchId, roundId, userId: fp.userId, reasonCode: fp.code, reasonAr: fp.reasonAr, reasonEn: fp.reasonEn } });
      }
      for (const uid of passedUserIds) {
        await tx.user.update({ where: { id: uid }, data: { roundsPassed: { increment: 1 }, xp: { increment: 50 } } });
      }
    });

    this.broadcast(roomId, 'round:results', { roundId, roundNumber: round.roundNumber, passedUserIds, eliminated: failedPlayers, remainingCount: passedUserIds.length });

    if (passedUserIds.length === 1) {
      await this.crownWinner(round.matchId, roomId, passedUserIds[0]);
      return;
    }

    setTimeout(() => {
      this.startNextRound(round.matchId, round.roundNumber + 1, false).catch((e) => this.logger.error(e.message));
    }, 6000);
  }

  private async crownWinner(matchId: string, roomId: string, winnerId: string) {
    const winner = await this.prisma.$transaction(async (tx) => {
      await tx.match.update({ where: { id: matchId }, data: { status: RoomStatus.FINISHED, winnerId, endedAt: new Date() } });
      await tx.room.update({ where: { id: roomId }, data: { status: RoomStatus.FINISHED } });
      const participants = await tx.roomPlayer.findMany({ where: { roomId } });
      for (const p of participants) {
        await tx.user.update({ where: { id: p.userId }, data: { matchesPlayed: { increment: 1 } } });
      }
      return tx.user.update({
        where: { id: winnerId },
        data: { matchesWon: { increment: 1 }, xp: { increment: 250 }, title: 'THE LAST SURVIVOR' },
        select: { id: true, username: true, playerTag: true, avatarUrl: true, title: true, xp: true, level: true },
      });
    });

    await this.rewardsService.evaluatePlayerRewards(winnerId, matchId, true);
    this.broadcast(roomId, 'match:winner', { matchId, winner, badge: 'FINAL_SURVIVOR' });
  }
}

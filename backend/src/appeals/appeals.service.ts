import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AppealStatus, PlayerRoundStatus } from '@prisma/client';
import { PrismaService } from '../common/prisma.service';
import { MatchEngineService } from '../match/match-engine.service';

@Injectable()
export class AppealsService {
  constructor(private readonly prisma: PrismaService, private readonly matchEngine: MatchEngineService) {}

  async fileAppeal(userId: string, submissionId: string, statement: string) {
    const sub = await this.prisma.submission.findUnique({ where: { id: submissionId } });
    if (!sub) throw new NotFoundException('Submission not found');
    if (sub.userId !== userId) throw new ForbiddenException('Not your submission');
    if (sub.status === PlayerRoundStatus.PASSED) throw new BadRequestException('Already passed');

    const appeal = await this.prisma.appeal.upsert({
      where: { submissionId },
      update: { statement, status: AppealStatus.OPEN },
      create: { submissionId, userId, statement, status: AppealStatus.OPEN },
    });
    await this.prisma.submission.update({ where: { id: submissionId }, data: { status: PlayerRoundStatus.UNDER_REVIEW } });
    return appeal;
  }

  async resolveAppeal(reviewerId: string, appealId: string, decision: 'UPHELD_PASSED' | 'REJECTED_FAILED', note: string) {
    const appeal = await this.prisma.appeal.findUnique({ where: { id: appealId }, include: { submission: true } });
    if (!appeal) throw new NotFoundException('Appeal not found');
    const newStatus = decision === 'UPHELD_PASSED' ? PlayerRoundStatus.PASSED : PlayerRoundStatus.FAILED;

    await this.prisma.$transaction([
      this.prisma.appeal.update({ where: { id: appealId }, data: { status: decision === 'UPHELD_PASSED' ? AppealStatus.UPHELD_PASSED : AppealStatus.REJECTED_FAILED, resolverNote: note, resolvedAt: new Date() } }),
      this.prisma.submission.update({ where: { id: appeal.submissionId }, data: { status: newStatus } }),
      this.prisma.evaluation.updateMany({ where: { submissionId: appeal.submissionId }, data: { verdict: newStatus, reviewedByHumanId: reviewerId, reasonAr: note || 'تمت المراجعة البشرية', reasonEn: note || 'Human reviewed' } }),
    ]);

    const pending = await this.prisma.submission.count({ where: { roundId: appeal.submission.roundId, status: PlayerRoundStatus.UNDER_REVIEW } });
    if (pending === 0) await this.matchEngine.finalizeRoundOutcomes(appeal.submission.roundId);
    return { resolved: true, status: newStatus };
  }
}

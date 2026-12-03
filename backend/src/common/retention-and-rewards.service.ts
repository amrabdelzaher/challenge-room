import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from './prisma.service';
import { S3Service } from './s3.service';

@Injectable()
export class RetentionAndRewardsService {
  private readonly logger = new Logger(RetentionAndRewardsService.name);

  constructor(private readonly prisma: PrismaService, private readonly s3: S3Service) {}

  @Cron(CronExpression.EVERY_HOUR)
  async purgeExpiredVideos() {
    const expired = await this.prisma.submission.findMany({
      where: { retainUntil: { lte: new Date() }, storageKey: { not: 'PURGED' } },
      take: 100,
    });
    for (const sub of expired) {
      try {
        await this.s3.deleteVideo(sub.storageKey);
        await this.prisma.submission.update({ where: { id: sub.id }, data: { storageKey: 'PURGED' } });
      } catch (err: any) {
        this.logger.warn(`Purge failed for ${sub.id}: ${err.message}`);
      }
    }
  }

  async evaluatePlayerRewards(userId: string, matchId: string, isWinner: boolean) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { achievements: { include: { achievement: true } } },
    });
    if (!user) return;

    const newLevel = Math.max(1, Math.floor(user.xp / 500) + 1);
    if (newLevel !== user.level) {
      await this.prisma.user.update({ where: { id: userId }, data: { level: newLevel } });
    }

    const owned = new Set(user.achievements.map((a) => a.achievement.code));
    const unlock: string[] = [];
    if (isWinner && !owned.has('FIRST_WIN')) unlock.push('FIRST_WIN');
    if (isWinner && !owned.has('FINAL_SURVIVOR')) unlock.push('FINAL_SURVIVOR');
    if (user.roundsPassed >= 10 && !owned.has('CHALLENGE_MASTER')) unlock.push('CHALLENGE_MASTER');

    for (const code of unlock) {
      const ach = await this.prisma.achievement.findUnique({ where: { code } });
      if (!ach) continue;
      await this.prisma.$transaction([
        this.prisma.userAchievement.create({ data: { userId, achievementId: ach.id } }),
        this.prisma.user.update({ where: { id: userId }, data: { xp: { increment: ach.xpReward } } }),
        this.prisma.notification.create({
          data: {
            userId,
            type: 'BADGE_UNLOCKED',
            titleAr: `شارة جديدة: ${ach.nameAr}`,
            titleEn: `Badge Unlocked: ${ach.nameEn}`,
            bodyAr: ach.descriptionAr,
            bodyEn: ach.descriptionEn,
            payload: { code, matchId },
          },
        }),
      ]);
    }
  }
}

import { Injectable } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';

@Injectable()
export class LeaderboardService {
  constructor(private readonly prisma: PrismaService) {}

  async getGlobalTop(limit = 50) {
    return this.prisma.user.findMany({
      where: { deletedAt: null, isSuspended: false },
      orderBy: [{ xp: 'desc' }, { matchesWon: 'desc' }],
      take: limit,
      select: {
        id: true,
        username: true,
        playerTag: true,
        avatarUrl: true,
        level: true,
        xp: true,
        title: true,
        matchesWon: true,
        roundsPassed: true,
      },
    });
  }
}

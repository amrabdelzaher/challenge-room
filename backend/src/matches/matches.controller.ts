import { Controller, Get, Param, Patch, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { PrismaService } from '../common/prisma.service';

@UseGuards(JwtAuthGuard)
@Controller('matches')
export class MatchesController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('history')
  async getMyHistory(@Req() req: any) {
    const memberships = await this.prisma.roomPlayer.findMany({
      where: { userId: req.user.id },
      orderBy: { joinedAt: 'desc' },
      take: 30,
      include: { room: { include: { match: { include: { winner: { select: { username: true } }, rounds: { select: { id: true } } } } } } },
    });
    return memberships.filter((m) => m.room.match).map((m) => ({
      matchId: m.room.match!.id,
      roomCode: m.room.code,
      status: m.room.match!.status,
      totalRounds: m.room.match!.rounds.length,
      isWinner: m.room.match!.winnerId === req.user.id,
      eliminatedAtRound: m.eliminatedAtRound,
      winnerName: m.room.match!.winner?.username || null,
    }));
  }

  @Get('notifications')
  getMyNotifications(@Req() req: any) {
    return this.prisma.notification.findMany({ where: { userId: req.user.id }, orderBy: { createdAt: 'desc' }, take: 50 });
  }

  @Patch('notifications/:id/read')
  markRead(@Req() req: any, @Param('id') id: string) {
    return this.prisma.notification.updateMany({ where: { id, userId: req.user.id }, data: { isRead: true } });
  }
}

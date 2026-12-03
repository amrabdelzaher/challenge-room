import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { PrismaService } from '../common/prisma.service';
import { MatchmakingService } from '../matchmaking/matchmaking.service';
import { LeaderboardService } from '../leaderboard/leaderboard.service';
import { BillingService } from '../billing/billing.service';

@Controller('global')
export class GlobalController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly matchmaking: MatchmakingService,
    private readonly leaderboard: LeaderboardService,
    private readonly billing: BillingService,
  ) {}

  @Get('leaderboard')
  getLeaderboard() {
    return this.leaderboard.getGlobalTop(50);
  }

  @Get('store')
  getStore() {
    return this.billing.getStoreCatalog();
  }

  @UseGuards(JwtAuthGuard)
  @Post('quick-match')
  quickMatch(@Req() req: any, @Body() body: { language?: string }) {
    return this.matchmaking.quickMatchGlobal(req.user.id, body?.language || 'ar');
  }

  @UseGuards(JwtAuthGuard)
  @Post('reports')
  reportAbuse(@Req() req: any, @Body() body: { reportedUserId?: string; submissionId?: string; reason: string; details?: string }) {
    return this.prisma.report.create({
      data: {
        reporterId: req.user.id,
        reportedUserId: body.reportedUserId,
        submissionId: body.submissionId,
        reason: body.reason,
        details: body.details,
      },
    });
  }

  @UseGuards(JwtAuthGuard)
  @Post('store/purchase')
  purchase(@Req() req: any, @Body() body: { sku: string }) {
    return this.billing.grantEntitlement(req.user.id, body.sku);
  }
}

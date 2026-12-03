import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { AdminGuard } from '../common/guards/roles.guard';
import { PrismaService } from '../common/prisma.service';

@UseGuards(JwtAuthGuard, AdminGuard)
@Controller('admin')
export class AdminController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('overview')
  async getOverview() {
    const [totalUsers, activeRooms, totalMatches, openAppeals, pendingReports] = await Promise.all([
      this.prisma.user.count({ where: { deletedAt: null } }),
      this.prisma.room.count({ where: { status: { in: ['WAITING', 'STARTING', 'IN_PROGRESS'] } } }),
      this.prisma.match.count(),
      this.prisma.appeal.count({ where: { status: 'OPEN' } }),
      this.prisma.report.count({ where: { status: 'PENDING' } }),
    ]);
    return { totalUsers, activeRooms, totalMatches, openAppeals, pendingReports, serverUptimeSeconds: Math.floor(process.uptime()) };
  }

  @Get('challenges') listChallenges() { return this.prisma.challenge.findMany({ orderBy: { createdAt: 'desc' } }); }
  @Post('challenges') createChallenge(@Body() body: any) { return this.prisma.challenge.create({ data: body }); }
  @Patch('challenges/:id') updateChallenge(@Param('id') id: string, @Body() body: any) { return this.prisma.challenge.update({ where: { id }, data: body }); }
  @Get('appeals') listAppeals() { return this.prisma.appeal.findMany({ where: { status: 'OPEN' }, include: { user: { select: { id: true, username: true, playerTag: true } }, submission: { include: { evaluation: true } } } }); }
  @Get('reports') listReports() { return this.prisma.report.findMany({ where: { status: 'PENDING' } }); }
  @Patch('users/:userId/suspend') suspendUser(@Param('userId') userId: string, @Body() body: { isSuspended: boolean }) { return this.prisma.user.update({ where: { id: userId }, data: { isSuspended: Boolean(body.isSuspended) } }); }
}

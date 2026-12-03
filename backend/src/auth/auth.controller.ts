import { Body, Controller, Delete, Get, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { PrismaService } from '../common/prisma.service';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService, private readonly prisma: PrismaService) {}

  @Post('register') register(@Body() body: any) { return this.authService.register(body); }
  @Post('login') login(@Body() body: { email: string; password: string }) { return this.authService.login(body.email, body.password); }
  @Post('refresh') refresh(@Body() body: { userId: string; refreshToken: string }) { return this.authService.refreshTokens(body.userId, body.refreshToken); }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  me(@Req() req: any) {
    return this.prisma.user.findUnique({ where: { id: req.user.id }, include: { achievements: { include: { achievement: true } } } });
  }

  @UseGuards(JwtAuthGuard)
  @Patch('settings')
  updateSettings(@Req() req: any, @Body() body: any) {
    return this.prisma.user.update({
      where: { id: req.user.id },
      data: { language: body.language, allowRoomPeerView: body.allowRoomPeerView, soundEffectsEnabled: body.soundEffectsEnabled, fcmToken: body.fcmToken },
    });
  }

  @UseGuards(JwtAuthGuard)
  @Delete('account')
  deleteAccount(@Req() req: any) { return this.authService.deleteAccount(req.user.id); }
}

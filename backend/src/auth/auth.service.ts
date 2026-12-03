import { BadRequestException, ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../common/prisma.service';

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService, private readonly jwtService: JwtService) {}

  async register(dto: { email: string; username: string; password: string; birthYear: number; parentalConsent?: boolean; language?: string }) {
    const age = new Date().getFullYear() - dto.birthYear;
    if (age < 13) throw new BadRequestException('Minimum age to use CHALLENGE ROOM AI is 13.');
    if (age < 18 && !dto.parentalConsent) throw new BadRequestException('Parental consent required for ages 13–17.');

    const exists = await this.prisma.user.findFirst({
      where: { OR: [{ email: dto.email.toLowerCase() }, { username: dto.username }] },
    });
    if (exists) throw new ConflictException('Email or username already registered');

    const passwordHash = await bcrypt.hash(dto.password, 12);
    const playerTag = `CR-${Math.floor(100000 + Math.random() * 900000)}`;

    const user = await this.prisma.user.create({
      data: {
        email: dto.email.toLowerCase(),
        username: dto.username.trim(),
        passwordHash,
        playerTag,
        birthYear: dto.birthYear,
        parentalConsent: Boolean(dto.parentalConsent),
        language: dto.language === 'en' ? 'en' : 'ar',
        avatarUrl: `https://api.dicebear.com/9.x/bottts-neutral/png?seed=${encodeURIComponent(dto.username)}`,
      },
    });
    return this.issueTokens(user.id, user.email, user.role);
  }

  async login(email: string, password: string) {
    const user = await this.prisma.user.findUnique({ where: { email: email.toLowerCase() } });
    if (!user || user.deletedAt) throw new UnauthorizedException('Invalid credentials');
    if (user.isSuspended) throw new UnauthorizedException('Account suspended');
    if (!(await bcrypt.compare(password, user.passwordHash))) throw new UnauthorizedException('Invalid credentials');
    return this.issueTokens(user.id, user.email, user.role);
  }

  async refreshTokens(userId: string, refreshToken: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.refreshTokenHash || !(await bcrypt.compare(refreshToken, user.refreshTokenHash))) {
      throw new UnauthorizedException('Session expired');
    }
    return this.issueTokens(user.id, user.email, user.role);
  }

  async deleteAccount(userId: string) {
    await this.prisma.user.update({
      where: { id: userId },
      data: { deletedAt: new Date(), email: `deleted_${userId}@anon.local`, username: `Deleted_${userId.slice(0, 6)}`, refreshTokenHash: null },
    });
    return { deleted: true };
  }

  private async issueTokens(userId: string, email: string, role: string) {
    const payload = { sub: userId, email, role };
    const accessToken = await this.jwtService.signAsync(payload, { secret: process.env.JWT_ACCESS_SECRET, expiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m' });
    const refreshToken = await this.jwtService.signAsync(payload, { secret: process.env.JWT_REFRESH_SECRET, expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '30d' });
    await this.prisma.user.update({ where: { id: userId }, data: { refreshTokenHash: await bcrypt.hash(refreshToken, 10) } });

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, playerTag: true, email: true, username: true, avatarUrl: true, role: true, language: true, xp: true, level: true, title: true, matchesPlayed: true, matchesWon: true, roundsPassed: true, allowRoomPeerView: true, soundEffectsEnabled: true },
    });
    return { accessToken, refreshToken, user };
  }
}

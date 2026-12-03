import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { RoomStatus } from '@prisma/client';
import { PrismaService } from '../common/prisma.service';
import { MatchEngineService } from '../match/match-engine.service';

@Injectable()
export class RoomsService {
  constructor(private readonly prisma: PrismaService, private readonly matchEngine: MatchEngineService) {}

  private generateRoomCode(): string {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    return Array.from({ length: 6 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  }

  async createRoom(userId: string, language = 'ar') {
    let code = this.generateRoomCode();
    while (await this.prisma.room.findUnique({ where: { code } })) code = this.generateRoomCode();
    const room = await this.prisma.room.create({
      data: { code, hostId: userId, language, status: RoomStatus.WAITING, players: { create: { userId, seatNumber: 1, isHost: true, isReady: true, isConnected: true } } },
      include: this.roomInclude(),
    });
    return this.sanitize(room);
  }

  async joinRoom(userId: string, codeOrToken: string) {
    const normalized = codeOrToken.trim().toUpperCase();
    const room = await this.prisma.room.findFirst({
      where: { OR: [{ code: normalized }, { inviteToken: codeOrToken.trim() }] },
      include: this.roomInclude(),
    });
    if (!room) throw new NotFoundException('Room not found');

    const existing = room.players.find((p) => p.userId === userId);
    if (existing) {
      await this.prisma.roomPlayer.update({ where: { id: existing.id }, data: { isConnected: true, lastHeartbeat: new Date() } });
      return this.getRoomState(room.id);
    }

    if (room.status !== RoomStatus.WAITING) throw new ForbiddenException('Match already started');
    if (room.players.length >= room.maxPlayers) throw new ConflictException('Room is full (5/5)');

    const taken = new Set(room.players.map((p) => p.seatNumber));
    let seatNumber = 1;
    while (taken.has(seatNumber)) seatNumber++;

    await this.prisma.roomPlayer.create({ data: { roomId: room.id, userId, seatNumber, isHost: false, isReady: false, isConnected: true } });
    return this.getRoomState(room.id);
  }

  async toggleReady(userId: string, roomId: string, isReady: boolean) {
    const room = await this.prisma.room.findUnique({ where: { id: roomId } });
    if (!room) throw new NotFoundException('Room not found');
    if (room.status !== RoomStatus.WAITING) throw new BadRequestException('Match already starting');
    await this.prisma.roomPlayer.update({ where: { roomId_userId: { roomId, userId } }, data: { isReady } });
    const refreshed = await this.getRoomState(roomId);
    if (refreshed.players.length === 5 && refreshed.players.every((p: any) => p.isReady)) {
      await this.matchEngine.triggerRoomCountdown(roomId);
    }
    return refreshed;
  }

  async leaveRoom(userId: string, roomId: string) {
    const room = await this.prisma.room.findUnique({ where: { id: roomId }, include: { players: { orderBy: { seatNumber: 'asc' } } } });
    if (!room) throw new NotFoundException('Room not found');
    if (room.status !== RoomStatus.WAITING) {
      await this.prisma.roomPlayer.updateMany({ where: { roomId, userId }, data: { isConnected: false } });
      return { left: true, inProgress: true };
    }
    await this.prisma.roomPlayer.deleteMany({ where: { roomId, userId } });
    const remaining = room.players.filter((p) => p.userId !== userId);
    if (remaining.length === 0) {
      await this.prisma.room.update({ where: { id: roomId }, data: { status: RoomStatus.CANCELLED } });
      return { cancelled: true };
    }
    if (room.hostId === userId) {
      await this.prisma.$transaction([
        this.prisma.room.update({ where: { id: roomId }, data: { hostId: remaining[0].userId } }),
        this.prisma.roomPlayer.update({ where: { id: remaining[0].id }, data: { isHost: true } }),
      ]);
    }
    return this.getRoomState(roomId);
  }

  async getRoomState(roomId: string) {
    const room = await this.prisma.room.findUnique({ where: { id: roomId }, include: this.roomInclude() });
    if (!room) throw new NotFoundException('Room not found');
    return this.sanitize(room);
  }

  private roomInclude() {
    return {
      players: { orderBy: { seatNumber: 'asc' as const }, include: { user: { select: { id: true, username: true, playerTag: true, avatarUrl: true, level: true, title: true } } } },
      match: { include: { rounds: { orderBy: { roundNumber: 'desc' as const }, take: 1, include: { challenge: true, submissions: { select: { id: true, userId: true, status: true, serverVerified: true, submittedAt: true, evaluation: true } } } } } },
    };
  }

  private sanitize(room: any) {
    return { ...room, inviteUrl: `${process.env.APP_URL || 'http://localhost:4000'}/join/${room.code}`, serverTime: new Date().toISOString() };
  }
}

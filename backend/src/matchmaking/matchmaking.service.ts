import { Injectable } from '@nestjs/common';
import { RoomStatus } from '@prisma/client';
import { PrismaService } from '../common/prisma.service';
import { RoomsService } from '../rooms/rooms.service';

@Injectable()
export class MatchmakingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly roomsService: RoomsService,
  ) {}

  async quickMatchGlobal(userId: string, language = 'ar') {
    const openRoom = await this.prisma.room.findFirst({
      where: {
        isPrivate: false,
        status: RoomStatus.WAITING,
        players: { none: { userId } },
      },
      include: { players: true },
      orderBy: { createdAt: 'asc' },
    });

    if (openRoom && openRoom.players.length < 5) {
      return this.roomsService.joinRoom(userId, openRoom.code);
    }

    const created = await this.roomsService.createRoom(userId, language);
    await this.prisma.room.update({
      where: { id: created.id },
      data: { isPrivate: false },
    });
    return this.roomsService.getRoomState(created.id);
  }
}

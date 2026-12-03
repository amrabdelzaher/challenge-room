import { ConnectedSocket, MessageBody, OnGatewayConnection, OnGatewayDisconnect, SubscribeMessage, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../common/prisma.service';
import { MatchEngineService } from '../match/match-engine.service';
import { RoomsService } from './rooms.service';

@WebSocketGateway({ cors: { origin: '*' }, namespace: '/realtime' })
export class RoomsGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer() server: Server;

  constructor(
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
    private readonly roomsService: RoomsService,
    private readonly matchEngine: MatchEngineService,
  ) {
    this.matchEngine.registerBroadcaster((roomId, event, payload) => {
      this.server.to(`room:${roomId}`).emit(event, payload);
    });
  }

  async handleConnection(client: Socket) {
    try {
      const token = client.handshake.auth?.token || client.handshake.headers?.authorization?.slice(7);
      if (!token) return client.disconnect();
      const payload = await this.jwtService.verifyAsync(token, { secret: process.env.JWT_ACCESS_SECRET });
      client.data.userId = payload.sub;
      client.join(`user:${payload.sub}`);
    } catch {
      client.disconnect();
    }
  }

  async handleDisconnect(client: Socket) {
    const { userId, roomId } = client.data;
    if (!userId || !roomId) return;
    await this.prisma.roomPlayer.updateMany({ where: { roomId, userId }, data: { isConnected: false } });
    const state = await this.roomsService.getRoomState(roomId).catch(() => null);
    if (state) this.server.to(`room:${roomId}`).emit('room:updated', state);
  }

  @SubscribeMessage('room:subscribe')
  async onSubscribe(@ConnectedSocket() client: Socket, @MessageBody() data: { roomId: string }) {
    const userId = client.data.userId;
    if (!userId || !data?.roomId) return;
    client.data.roomId = data.roomId;
    client.join(`room:${data.roomId}`);
    await this.prisma.roomPlayer.updateMany({ where: { roomId: data.roomId, userId }, data: { isConnected: true, lastHeartbeat: new Date() } });
    const state = await this.roomsService.getRoomState(data.roomId);
    this.server.to(`room:${data.roomId}`).emit('room:updated', state);
    return state;
  }

  emitSubmissionReceived(roomId: string, payload: any) {
    this.server.to(`room:${roomId}`).emit('submission:verified', payload);
  }
}

import { Body, Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RoomsService } from './rooms.service';
import { RoomsGateway } from './rooms.gateway';

@UseGuards(JwtAuthGuard)
@Controller('rooms')
export class RoomsController {
  constructor(private readonly roomsService: RoomsService, private readonly roomsGateway: RoomsGateway) {}

  @Post() createRoom(@Req() req: any, @Body() body: { language?: string }) { return this.roomsService.createRoom(req.user.id, body?.language || 'ar'); }

  @Post('join')
  async joinRoom(@Req() req: any, @Body() body: { code: string }) {
    const state = await this.roomsService.joinRoom(req.user.id, body.code);
    this.roomsGateway.server.to(`room:${state.id}`).emit('room:updated', state);
    return state;
  }

  @Post(':roomId/ready')
  async setReady(@Req() req: any, @Param('roomId') roomId: string, @Body() body: { isReady: boolean }) {
    const state = await this.roomsService.toggleReady(req.user.id, roomId, Boolean(body.isReady));
    this.roomsGateway.server.to(`room:${roomId}`).emit('room:updated', state);
    return state;
  }

  @Post(':roomId/leave')
  async leaveRoom(@Req() req: any, @Param('roomId') roomId: string) {
    const result = await this.roomsService.leaveRoom(req.user.id, roomId);
    if (!result.cancelled) this.roomsGateway.server.to(`room:${roomId}`).emit('room:updated', result);
    return result;
  }

  @Get(':roomId') getRoom(@Param('roomId') roomId: string) { return this.roomsService.getRoomState(roomId); }
}

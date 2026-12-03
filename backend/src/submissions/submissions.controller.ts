import { Body, Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { SubmissionsService } from './submissions.service';

@UseGuards(JwtAuthGuard)
@Controller('submissions')
export class SubmissionsController {
  constructor(private readonly submissionsService: SubmissionsService) {}

  @Post('presign') presign(@Req() req: any, @Body() body: any) { return this.submissionsService.requestUploadUrl(req.user.id, body.roundId, body.mimeType || 'video/mp4', body.fileSizeBytes); }
  @Post('confirm') confirm(@Req() req: any, @Body() body: any) { return this.submissionsService.confirmUpload(req.user.id, body); }
  @Get('round/:roundId/gallery') gallery(@Req() req: any, @Param('roundId') roundId: string) { return this.submissionsService.getRoundGallery(req.user.id, roundId); }
}

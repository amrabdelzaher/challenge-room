import { Body, Controller, Param, Post, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { AdminGuard } from '../common/guards/roles.guard';
import { AppealsService } from './appeals.service';

@UseGuards(JwtAuthGuard)
@Controller('appeals')
export class AppealsController {
  constructor(private readonly appealsService: AppealsService) {}

  @Post() fileAppeal(@Req() req: any, @Body() body: { submissionId: string; statement: string }) { return this.appealsService.fileAppeal(req.user.id, body.submissionId, body.statement); }

  @UseGuards(AdminGuard)
  @Post(':appealId/resolve')
  resolveAppeal(@Req() req: any, @Param('appealId') appealId: string, @Body() body: { decision: 'UPHELD_PASSED' | 'REJECTED_FAILED'; note: string }) {
    return this.appealsService.resolveAppeal(req.user.id, appealId, body.decision, body.note);
  }
}

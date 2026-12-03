import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';
import { PrismaService } from './common/prisma.service';
import { RedisService } from './common/redis.service';
import { S3Service } from './common/s3.service';
import { RetentionAndRewardsService } from './common/retention-and-rewards.service';
import { AuthController } from './auth/auth.controller';
import { AuthService } from './auth/auth.service';
import { AiEngineService } from './ai/ai-engine.service';
import { MatchEngineService } from './match/match-engine.service';
import { RoomsController } from './rooms/rooms.controller';
import { RoomsService } from './rooms/rooms.service';
import { RoomsGateway } from './rooms/rooms.gateway';
import { SubmissionsController } from './submissions/submissions.controller';
import { SubmissionsService } from './submissions/submissions.service';
import { AppealsController } from './appeals/appeals.controller';
import { AppealsService } from './appeals/appeals.service';
import { MatchesController } from './matches/matches.controller';
import { AdminController } from './admin/admin.controller';
import { GlobalController } from './global.controller';
import { MatchmakingService } from './matchmaking/matchmaking.service';
import { LeaderboardService } from './leaderboard/leaderboard.service';
import { BillingService } from './billing/billing.service';

@Module({
  imports: [
    JwtModule.register({}),
    ScheduleModule.forRoot(),
    ThrottlerModule.forRoot([{ ttl: 60000, limit: 120 }]),
  ],
  controllers: [AuthController, RoomsController, SubmissionsController, AppealsController, MatchesController, AdminController, GlobalController],
  providers: [
    PrismaService, RedisService, S3Service, RetentionAndRewardsService,
    AuthService, AiEngineService, MatchEngineService, RoomsService, RoomsGateway, SubmissionsService, AppealsService,
    MatchmakingService, LeaderboardService, BillingService,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule {}

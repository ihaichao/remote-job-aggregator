import { Module } from '@nestjs/common';
import { JobsController, MemberController } from './jobs.controller';
import { JobsService } from './jobs.service';

@Module({
  controllers: [JobsController, MemberController],
  providers: [JobsService],
})
export class JobsModule {}

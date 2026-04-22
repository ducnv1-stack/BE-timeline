import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { TimelinesController } from "./timelines.controller";
import { TimelinesService } from "./timelines.service";

import { RecurringModule } from "../recurring/recurring.module";

@Module({
  imports: [JwtModule.register({}), RecurringModule],
  controllers: [TimelinesController],
  providers: [TimelinesService],
  exports: [TimelinesService],
})
export class TimelinesModule {}

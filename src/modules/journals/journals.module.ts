import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { JournalsController } from "./journals.controller";
import { JournalsService } from "./journals.service";

@Module({
  imports: [JwtModule],
  controllers: [JournalsController],
  providers: [JournalsService],
  exports: [JournalsService],
})
export class JournalsModule {}

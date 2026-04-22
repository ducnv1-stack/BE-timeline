import { Body, Controller, Get, Param, Post, UseGuards } from "@nestjs/common";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import type { JwtPayload } from "../auth/interfaces/jwt-payload.interface";
import { CreateJournalDto } from "./dto/journal.dto";
import { JournalsService } from "./journals.service";

@UseGuards(JwtAuthGuard)
@Controller("journals")
export class JournalsController {
  constructor(private readonly journalsService: JournalsService) {}

  @Get(":date")
  findByDate(@CurrentUser() user: JwtPayload, @Param("date") date: string) {
    return this.journalsService.findByDate(user.sub, date);
  }

  @Post()
  upsert(@CurrentUser() user: JwtPayload, @Body() dto: CreateJournalDto) {
    return this.journalsService.upsert(user.sub, dto);
  }
}

import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from "@nestjs/common";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import type { JwtPayload } from "../auth/interfaces/jwt-payload.interface";
import { CreateTimelineDto } from "./dto/create-timeline.dto";
import { UpdateTimelineDto } from "./dto/update-timeline.dto";
import { TimelinesService } from "./timelines.service";

@UseGuards(JwtAuthGuard)
@Controller("timelines")
export class TimelinesController {
  constructor(private readonly timelinesService: TimelinesService) {}

  @Post()
  create(@CurrentUser() user: JwtPayload, @Body() dto: CreateTimelineDto) {
    return this.timelinesService.create(user.sub, dto);
  }

  @Get(":date")
  findByDate(@CurrentUser() user: JwtPayload, @Param("date") date: string) {
    return this.timelinesService.findByDate(user.sub, date);
  }

  @Patch(":id")
  update(
    @CurrentUser() user: JwtPayload,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: UpdateTimelineDto,
  ) {
    return this.timelinesService.update(user.sub, id, dto);
  }

  @Post(":id/start-day")
  startDay(@CurrentUser() user: JwtPayload, @Param("id", ParseUUIDPipe) id: string) {
    return this.timelinesService.startDay(user.sub, id);
  }

  @Post(":id/close-day")
  closeDay(@CurrentUser() user: JwtPayload, @Param("id", ParseUUIDPipe) id: string) {
    return this.timelinesService.closeDay(user.sub, id);
  }

  @Delete(":id")
  remove(@CurrentUser() user: JwtPayload, @Param("id", ParseUUIDPipe) id: string) {
    return this.timelinesService.remove(user.sub, id);
  }
}

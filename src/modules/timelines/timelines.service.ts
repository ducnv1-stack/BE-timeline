import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { TimelineStatus } from "@prisma/client";
import { PrismaService } from "../../prisma/prisma.service";
import { parseTimeToMinutes } from "../../common/utils/time.util";
import { CreateTimelineDto } from "./dto/create-timeline.dto";
import { UpdateTimelineDto } from "./dto/update-timeline.dto";

import { RecurringService } from "../recurring/recurring.service";

@Injectable()
export class TimelinesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly recurringService: RecurringService,
  ) {}

  async create(userId: string, dto: CreateTimelineDto) {
    this.validateTimelineBounds(dto.startTime, dto.endTime);

    const existing = await this.prisma.timeline.findUnique({
      where: {
        userId_date: {
          userId,
          date: dto.date,
        },
      },
    });

    if (existing) {
      throw new BadRequestException("Timeline already exists for this date");
    }

    const timeline = await this.prisma.timeline.create({
      data: {
        userId,
        date: dto.date,
        timezone: dto.timezone,
        startTime: dto.startTime,
        endTime: dto.endTime,
        slotDuration: dto.slotDuration,
      },
    });

    // Generate recurring tasks
    await this.recurringService.generateTasksForTimeline(userId, timeline.id, dto.date);

    return this.prisma.timeline.findUnique({
      where: { id: timeline.id },
      include: {
        tasks: {
          where: { deletedAt: null },
          orderBy: { plannedStart: "asc" },
        },
      },
    });
  }

  async findByDate(userId: string, date: string) {
    let timeline = await this.prisma.timeline.findUnique({
      where: {
        userId_date: {
          userId,
          date,
        },
      },
      include: {
        tasks: {
          where: { deletedAt: null },
          orderBy: { plannedStart: "asc" },
        },
      },
    });

    if (!timeline) {
      throw new NotFoundException("Timeline not found");
    }

    // Attempt to generate tasks if any new recurring rules match
    await this.recurringService.generateTasksForTimeline(userId, timeline.id, date);

    // Re-fetch with new tasks
    return this.prisma.timeline.findUnique({
      where: { id: timeline.id },
      include: {
        tasks: {
          where: { deletedAt: null },
          orderBy: { plannedStart: "asc" },
        },
      },
    });
  }

  async update(userId: string, id: string, dto: UpdateTimelineDto) {
    const timeline = await this.requireTimeline(userId, id);
    const startTime = dto.startTime ?? timeline.startTime;
    const endTime = dto.endTime ?? timeline.endTime;

    this.validateTimelineBounds(startTime, endTime);

    return this.prisma.timeline.update({
      where: { id },
      data: dto,
      include: {
        tasks: {
          where: { deletedAt: null },
          orderBy: { plannedStart: "asc" },
        },
      },
    });
  }

  async startDay(userId: string, id: string) {
    await this.requireTimeline(userId, id);

    return this.prisma.timeline.update({
      where: { id },
      data: { status: TimelineStatus.ACTIVE },
    });
  }

  async closeDay(userId: string, id: string) {
    await this.requireTimeline(userId, id);

    return this.prisma.timeline.update({
      where: { id },
      data: { status: TimelineStatus.CLOSED },
    });
  }

  async remove(userId: string, id: string) {
    await this.requireTimeline(userId, id);
    return this.prisma.timeline.delete({
      where: { id },
    });
  }

  private async requireTimeline(userId: string, id: string) {
    const timeline = await this.prisma.timeline.findFirst({
      where: { id, userId },
    });

    if (!timeline) {
      throw new NotFoundException("Timeline not found");
    }

    return timeline;
  }

  private validateTimelineBounds(startTime: string, endTime: string) {
    if (parseTimeToMinutes(startTime) >= parseTimeToMinutes(endTime)) {
      throw new BadRequestException("startTime must be earlier than endTime");
    }
  }
}

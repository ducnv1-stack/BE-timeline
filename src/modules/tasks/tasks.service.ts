import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { TaskLogAction, TaskStatus } from "@prisma/client";
import { differenceInMinutes, parseTimeToMinutes } from "../../common/utils/time.util";
import { PrismaService } from "../../prisma/prisma.service";
import { CreateTaskDto } from "./dto/create-task.dto";
import { UpdateTaskDto } from "./dto/update-task.dto";

@Injectable()
export class TasksService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: string, dto: CreateTaskDto) {
    const timeline = await this.requireTimeline(userId, dto.timelineId);
    const plannedStart = new Date(dto.plannedStart);
    const plannedEnd = new Date(dto.plannedEnd);
    const plannedDuration = differenceInMinutes(plannedStart, plannedEnd);

    this.validateTaskWindow(timeline.date, timeline.startTime, timeline.endTime, plannedStart, plannedEnd);
    await this.assertTaskFitsTimeline(userId, timeline.id, plannedDuration);
    await this.assertNoOverlap(userId, timeline.id, plannedStart, plannedEnd);

    const task = await this.prisma.task.create({
      data: {
        userId,
        timelineId: timeline.id,
        title: dto.title,
        description: dto.description,
        tag: dto.tag,
        priority: dto.priority ?? 0,
        plannedStart,
        plannedEnd,
        plannedDuration,
      },
    });

    await this.prisma.taskLog.create({
      data: {
        taskId: task.id,
        timelineId: task.timelineId,
        userId,
        action: TaskLogAction.CREATE,
        metadata: {
          title: task.title,
          plannedDuration,
        },
      },
    });

    return task;
  }

  async findAll(userId: string, date?: string) {
    return this.prisma.task.findMany({
      where: {
        userId,
        deletedAt: null,
        ...(date
          ? {
              timeline: {
                date,
              },
            }
          : {}),
      },
      orderBy: { plannedStart: "asc" },
    });
  }

  async findOne(userId: string, id: string) {
    const task = await this.prisma.task.findFirst({
      where: {
        id,
        userId,
        deletedAt: null,
      },
    });

    if (!task) {
      throw new NotFoundException("Task not found");
    }

    return task;
  }

  async update(userId: string, id: string, dto: UpdateTaskDto) {
    const task = await this.requireTask(userId, id);

    if (task.status === TaskStatus.RUNNING) {
      throw new BadRequestException("Running tasks cannot be edited directly");
    }

    const plannedStart = dto.plannedStart ? new Date(dto.plannedStart) : task.plannedStart;
    const plannedEnd = dto.plannedEnd ? new Date(dto.plannedEnd) : task.plannedEnd;
    const plannedDuration = differenceInMinutes(plannedStart, plannedEnd);
    const timeline = await this.requireTimeline(userId, task.timelineId);

    this.validateTaskWindow(timeline.date, timeline.startTime, timeline.endTime, plannedStart, plannedEnd);
    await this.assertTaskFitsTimeline(userId, timeline.id, plannedDuration, task.id);
    await this.assertNoOverlap(userId, timeline.id, plannedStart, plannedEnd, task.id);

    const updated = await this.prisma.task.update({
      where: { id },
      data: {
        title: dto.title,
        description: dto.description,
        tag: dto.tag,
        priority: dto.priority,
        plannedStart,
        plannedEnd,
        plannedDuration,
      },
    });

    await this.prisma.taskLog.create({
      data: {
        taskId: updated.id,
        timelineId: updated.timelineId,
        userId,
        action: TaskLogAction.UPDATE,
        metadata: {
          plannedStart: updated.plannedStart,
          plannedEnd: updated.plannedEnd,
        },
      },
    });

    return updated;
  }

  async remove(userId: string, id: string) {
    const task = await this.requireTask(userId, id);

    if (task.status === TaskStatus.RUNNING) {
      throw new BadRequestException("Running tasks cannot be deleted");
    }

    const deleted = await this.prisma.task.update({
      where: { id },
      data: { deletedAt: new Date() },
    });

    await this.prisma.taskLog.create({
      data: {
        taskId: task.id,
        timelineId: task.timelineId,
        userId,
        action: TaskLogAction.DELETE,
      },
    });

    return {
      id: deleted.id,
      deletedAt: deleted.deletedAt,
    };
  }

  async startTask(userId: string, id: string) {
    const task = await this.requireTask(userId, id);

    if (task.status !== TaskStatus.PENDING) {
      throw new BadRequestException("Only PENDING tasks can be started");
    }

    const now = new Date();

    const updated = await this.prisma.task.update({
      where: { id },
      data: {
        status: TaskStatus.RUNNING,
        actualStart: now,
      },
    });

    await this.prisma.taskLog.create({
      data: {
        taskId: id,
        timelineId: task.timelineId,
        userId,
        action: TaskLogAction.START,
        fromTime: now,
      },
    });

    return updated;
  }

  async completeTask(userId: string, id: string) {
    const task = await this.requireTask(userId, id);

    if (task.status !== TaskStatus.RUNNING) {
      throw new BadRequestException("Only RUNNING tasks can be completed");
    }

    const now = new Date();
    const actualStart = task.actualStart ?? now;
    const actualDuration = differenceInMinutes(actualStart, now);

    const updated = await this.prisma.task.update({
      where: { id },
      data: {
        status: TaskStatus.DONE,
        actualEnd: now,
        actualDuration,
        completedAt: now,
      },
    });

    await this.prisma.taskLog.create({
      data: {
        taskId: id,
        timelineId: task.timelineId,
        userId,
        action: TaskLogAction.COMPLETE,
        fromTime: actualStart,
        toTime: now,
        metadata: { actualDuration },
      },
    });

    return updated;
  }

  async failTask(userId: string, id: string, reason?: string) {
    const task = await this.requireTask(userId, id);

    if (task.status !== TaskStatus.RUNNING && task.status !== TaskStatus.PENDING) {
      throw new BadRequestException("Only PENDING or RUNNING tasks can be marked as failed");
    }

    const now = new Date();

    const updated = await this.prisma.task.update({
      where: { id },
      data: {
        status: TaskStatus.FAILED,
        actualEnd: now,
        failedReason: reason ?? null,
      },
    });

    await this.prisma.taskLog.create({
      data: {
        taskId: id,
        timelineId: task.timelineId,
        userId,
        action: TaskLogAction.FAIL,
        toTime: now,
        metadata: { reason },
      },
    });

    return updated;
  }

  async skipTask(userId: string, id: string) {
    const task = await this.requireTask(userId, id);

    if (task.status !== TaskStatus.PENDING) {
      throw new BadRequestException("Only PENDING tasks can be skipped");
    }

    const updated = await this.prisma.task.update({
      where: { id },
      data: { status: TaskStatus.SKIPPED },
    });

    await this.prisma.taskLog.create({
      data: {
        taskId: id,
        timelineId: task.timelineId,
        userId,
        action: TaskLogAction.SKIP,
      },
    });

    return updated;
  }

  private async requireTimeline(userId: string, timelineId: string) {
    const timeline = await this.prisma.timeline.findFirst({
      where: { id: timelineId, userId },
    });

    if (!timeline) {
      throw new NotFoundException("Timeline not found");
    }

    return timeline;
  }

  private async requireTask(userId: string, id: string) {
    const task = await this.prisma.task.findFirst({
      where: { id, userId, deletedAt: null },
    });

    if (!task) {
      throw new NotFoundException("Task not found");
    }

    return task;
  }

  private validateTaskWindow(
    timelineDate: string,
    timelineStartTime: string,
    timelineEndTime: string,
    plannedStart: Date,
    plannedEnd: Date,
  ) {
    const duration = differenceInMinutes(plannedStart, plannedEnd);

    if (duration <= 0) {
      throw new BadRequestException("plannedEnd must be later than plannedStart");
    }

    const startIsoDate = plannedStart.toISOString().slice(0, 10);
    const endIsoDate = plannedEnd.toISOString().slice(0, 10);

    if (startIsoDate !== timelineDate || endIsoDate !== timelineDate) {
      throw new BadRequestException("Task must stay inside the timeline date");
    }

    const startMinutes = plannedStart.getUTCHours() * 60 + plannedStart.getUTCMinutes();
    const endMinutes = plannedEnd.getUTCHours() * 60 + plannedEnd.getUTCMinutes();

    if (
      startMinutes < parseTimeToMinutes(timelineStartTime) ||
      endMinutes > parseTimeToMinutes(timelineEndTime)
    ) {
      throw new BadRequestException("Task must remain inside timeline boundaries");
    }
  }

  private async assertNoOverlap(
    userId: string,
    timelineId: string,
    plannedStart: Date,
    plannedEnd: Date,
    ignoreTaskId?: string,
  ) {
    const overlap = await this.prisma.task.findFirst({
      where: {
        userId,
        timelineId,
        deletedAt: null,
        ...(ignoreTaskId ? { id: { not: ignoreTaskId } } : {}),
        plannedStart: { lt: plannedEnd },
        plannedEnd: { gt: plannedStart },
      },
    });

    if (overlap) {
      throw new BadRequestException("Task overlaps with an existing task");
    }
  }

  private async assertTaskFitsTimeline(
    userId: string,
    timelineId: string,
    plannedDuration: number,
    ignoreTaskId?: string,
  ) {
    const timeline = await this.requireTimeline(userId, timelineId);
    const tasks = await this.prisma.task.findMany({
      where: {
        userId,
        timelineId,
        deletedAt: null,
        ...(ignoreTaskId ? { id: { not: ignoreTaskId } } : {}),
      },
      select: {
        plannedDuration: true,
      },
    });

    const usedCapacity = tasks.reduce((sum, item) => sum + item.plannedDuration, 0);
    const totalCapacity = parseTimeToMinutes(timeline.endTime) - parseTimeToMinutes(timeline.startTime);

    if (usedCapacity + plannedDuration > totalCapacity) {
      throw new BadRequestException("Total planned workload exceeds timeline capacity");
    }
  }
}

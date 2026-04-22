import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";
import { CreateRecurringRuleDto, UpdateRecurringRuleDto, RecurringFrequency } from "./dto/recurring-rule.dto";
import { TaskStatus } from "@prisma/client";

@Injectable()
export class RecurringService {
  constructor(private prisma: PrismaService) {}

  async createRule(userId: string, dto: CreateRecurringRuleDto) {
    return this.prisma.recurringRule.create({
      data: {
        ...dto,
        userId,
      },
    });
  }

  async getRules(userId: string) {
    return this.prisma.recurringRule.findMany({
      where: { userId },
      include: { exceptions: true },
    });
  }

  async updateRule(userId: string, id: string, dto: UpdateRecurringRuleDto) {
    const rule = await this.prisma.recurringRule.findFirst({
      where: { id, userId },
    });
    if (!rule) throw new NotFoundException("Recurring rule not found");

    return this.prisma.recurringRule.update({
      where: { id },
      data: dto,
    });
  }

  async deleteRule(userId: string, id: string) {
    const rule = await this.prisma.recurringRule.findFirst({
      where: { id, userId },
    });
    if (!rule) throw new NotFoundException("Recurring rule not found");

    return this.prisma.recurringRule.delete({ where: { id } });
  }

  /**
   * Logic to check if a recurring rule applies to a specific date string (YYYY-MM-DD)
   */
  matchesDate(rule: any, dateStr: string): boolean {
    if (!rule.isActive) return false;

    const date = new Date(dateStr);
    const start = new Date(rule.startDate);
    
    // Check if date is within [startDate, endDate]
    if (date < start) return false;
    if (rule.endDate && date > new Date(rule.endDate)) return false;

    // Check frequency
    if (rule.frequency === RecurringFrequency.DAILY) {
      const diffTime = Math.abs(date.getTime() - start.getTime());
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      return diffDays % rule.intervalValue === 0;
    }

    if (rule.frequency === RecurringFrequency.WEEKLY) {
      const day = date.getDay(); // 0-6
      return rule.daysOfWeek.includes(day);
    }

    if (rule.frequency === RecurringFrequency.CUSTOM) {
      // Basic custom logic: just check start date for now
      return dateStr === rule.startDate;
    }

    return false;
  }

  /**
   * Generates tasks for a timeline if they haven't been generated yet
   */
  async generateTasksForTimeline(userId: string, timelineId: string, dateStr: string) {
    const rules = await this.prisma.recurringRule.findMany({
      where: { userId, isActive: true },
    });

    const existingRecurringTasks = await this.prisma.task.findMany({
      where: { 
        timelineId, 
        recurringRuleId: { not: null },
        deletedAt: null,
      },
    });

    const exceptions = await this.prisma.recurringException.findMany({
      where: { userId, date: dateStr },
    });

    for (const rule of rules) {
      // Check if task already generated for this rule and this timeline
      if (existingRecurringTasks.some(t => t.recurringRuleId === rule.id)) continue;

      // Check if exception exists
      const exception = exceptions.find(e => e.recurringRuleId === rule.id);
      if (exception && exception.exceptionType === "SKIP") continue;

      if (this.matchesDate(rule, dateStr)) {
        // Construct planned start/end
        const [hours, minutes] = rule.startTime.split(":").map(Number);
        const plannedStart = new Date(dateStr);
        plannedStart.setHours(hours, minutes, 0, 0);

        const plannedEnd = new Date(plannedStart.getTime() + rule.duration * 60000);

        await this.prisma.task.create({
          data: {
            userId,
            timelineId,
            recurringRuleId: rule.id,
            title: rule.title,
            description: rule.description,
            tag: rule.tag,
            priority: rule.priority,
            plannedStart,
            plannedEnd,
            plannedDuration: rule.duration,
            status: TaskStatus.PENDING,
          },
        });
      }
    }
  }

  async createException(userId: string, ruleId: string, date: string, type: "SKIP" | "OVERRIDE") {
    return this.prisma.recurringException.upsert({
      where: { recurringRuleId_date: { recurringRuleId: ruleId, date } },
      create: { userId, recurringRuleId: ruleId, date, exceptionType: type },
      update: { exceptionType: type },
    });
  }
}

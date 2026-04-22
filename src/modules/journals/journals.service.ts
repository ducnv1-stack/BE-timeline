import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";
import { CreateJournalDto } from "./dto/journal.dto";

@Injectable()
export class JournalsService {
  constructor(private readonly prisma: PrismaService) {}

  async findByDate(userId: string, date: string) {
    const journal = await this.prisma.journal.findUnique({
      where: {
        userId_date: {
          userId,
          date,
        },
      },
    });

    if (!journal) {
      return null;
    }

    return journal;
  }

  async upsert(userId: string, dto: CreateJournalDto) {
    return this.prisma.journal.upsert({
      where: {
        userId_date: {
          userId,
          date: dto.date,
        },
      },
      update: {
        mood: dto.mood,
        reflection: dto.reflection,
        lessons: dto.lessons,
        stats: dto.stats,
      },
      create: {
        userId,
        date: dto.date,
        mood: dto.mood,
        reflection: dto.reflection,
        lessons: dto.lessons,
        stats: dto.stats,
      },
    });
  }
}

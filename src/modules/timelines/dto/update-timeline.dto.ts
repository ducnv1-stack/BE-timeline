import { IsEnum, IsInt, IsOptional, IsString, Matches, Min } from "class-validator";
import { TimelineStatus } from "@prisma/client";

export class UpdateTimelineDto {
  @IsOptional()
  @IsString()
  @Matches(/^([01]\d|2[0-3]):([0-5]\d)$/)
  startTime?: string;

  @IsOptional()
  @IsString()
  @Matches(/^([01]\d|2[0-3]):([0-5]\d)$/)
  endTime?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  slotDuration?: number;

  @IsOptional()
  @IsString()
  timezone?: string;

  @IsOptional()
  @IsEnum(TimelineStatus)
  status?: TimelineStatus;
}

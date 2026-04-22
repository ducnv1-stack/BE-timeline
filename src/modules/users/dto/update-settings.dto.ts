import { IsBoolean, IsInt, IsOptional, Min } from "class-validator";

export class UpdateSettingsDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  defaultBreakDuration?: number;

  @IsOptional()
  @IsBoolean()
  autoStartBreak?: boolean;

  @IsOptional()
  @IsBoolean()
  soundEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  browserNotificationEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  pushNotificationEnabled?: boolean;
}

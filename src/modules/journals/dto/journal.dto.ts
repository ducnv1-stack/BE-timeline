import { IsNotEmpty, IsOptional, IsString, IsObject } from "class-validator";

export class CreateJournalDto {
  @IsNotEmpty()
  @IsString()
  date: string;

  @IsOptional()
  @IsString()
  mood?: string;

  @IsOptional()
  @IsString()
  reflection?: string;

  @IsOptional()
  @IsString()
  lessons?: string;

  @IsOptional()
  @IsObject()
  stats?: any;
}

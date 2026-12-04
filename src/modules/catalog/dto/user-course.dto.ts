import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsArray, IsInt, IsOptional, IsString, Min } from 'class-validator';

export class UpsertUserCourseDto {
  @ApiProperty({ example: '6b1122f7727cebbf81b6d80a' })
  @IsString()
  userId!: string;

  @ApiProperty({ example: 'sub-1796355936699' })
  @IsString()
  subCategoryId!: string;

  @ApiPropertyOptional({ example: 'Japanese Language N5' })
  @IsOptional()
  @IsString()
  subCategoryTitle?: string;

  @ApiPropertyOptional({ example: '/japanese-language' })
  @IsOptional()
  @IsString()
  categoryPageRoute?: string;

  @ApiPropertyOptional({ example: '/exam/sub-1796355936699' })
  @IsOptional()
  @IsString()
  examPath?: string;

  @ApiPropertyOptional({ example: 2 })
  @IsOptional()
  @IsInt()
  @Min(1)
  totalLevels?: number;

  @ApiPropertyOptional({ example: [1] })
  @IsOptional()
  @IsArray()
  completedLevelNumbers?: number[];

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  lastLevelNumber?: number;

  @ApiPropertyOptional({ example: 15 })
  @IsOptional()
  @IsInt()
  @Min(0)
  xpEarned?: number;
}

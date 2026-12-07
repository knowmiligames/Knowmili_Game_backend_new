import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsIn, IsOptional, IsString, MinLength } from 'class-validator';

export class RegisterDto {
  @ApiProperty({ example: 'John Doe' })
  @IsString()
  @MinLength(2)
  displayName!: string;

  @ApiProperty({ example: 'john.doe@example.com' })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: 'StrongPass123!', minLength: 8 })
  @IsString()
  @MinLength(8)
  password!: string;

  @ApiPropertyOptional({
    enum: ['JLPT_N5', 'JLPT_N4', 'JFT_BASIC', 'SSW_SKILL_TEST'],
    default: 'JLPT_N5',
  })
  @IsOptional()
  @IsIn(['JLPT_N5', 'JLPT_N4', 'JFT_BASIC', 'SSW_SKILL_TEST'])
  targetTrack?: 'JLPT_N5' | 'JLPT_N4' | 'JFT_BASIC' | 'SSW_SKILL_TEST';

  @ApiPropertyOptional({ enum: ['en', 'si', 'ta', 'vi', 'id', 'ne'], default: 'en' })
  @IsOptional()
  @IsIn(['en', 'si', 'ta', 'vi', 'id', 'ne'])
  locale?: 'en' | 'si' | 'ta' | 'vi' | 'id' | 'ne';

  @ApiPropertyOptional({ enum: ['STUDENT', 'TEACHER'], default: 'STUDENT' })
  @IsOptional()
  @IsIn(['STUDENT', 'TEACHER'])
  accountType?: 'STUDENT' | 'TEACHER';
}

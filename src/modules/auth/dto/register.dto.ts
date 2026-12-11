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

  @ApiPropertyOptional({ default: 'JLPT_N5' })
  @IsOptional()
  @IsString()
  targetTrack?: string;

  @ApiPropertyOptional({ enum: ['en', 'si', 'ta', 'vi', 'id', 'ne'], default: 'en' })
  @IsOptional()
  @IsString()
  locale?: string;

  @ApiPropertyOptional({ enum: ['STUDENT', 'TEACHER'], default: 'STUDENT' })
  @IsOptional()
  @IsIn(['STUDENT', 'TEACHER'])
  accountType?: 'STUDENT' | 'TEACHER';
}

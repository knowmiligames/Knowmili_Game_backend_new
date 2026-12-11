import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MinLength } from 'class-validator';

export class GoogleAuthDto {
  @ApiPropertyOptional({ description: 'Google OAuth 2.0 access token from GIS Token Client' })
  @IsOptional()
  @IsString()
  accessToken?: string;

  @ApiPropertyOptional({ description: 'Google OpenID Connect ID token credential' })
  @IsOptional()
  @IsString()
  idToken?: string;

  @ApiPropertyOptional({ enum: ['STUDENT', 'TEACHER'], default: 'STUDENT' })
  @IsOptional()
  @IsIn(['STUDENT', 'TEACHER'])
  accountType?: 'STUDENT' | 'TEACHER';
}

export class SaveGoogleClientConfigDto {
  @ApiProperty({ example: '1234567890-abcdefg.apps.googleusercontent.com' })
  @IsString()
  @MinLength(12)
  clientId!: string;
}

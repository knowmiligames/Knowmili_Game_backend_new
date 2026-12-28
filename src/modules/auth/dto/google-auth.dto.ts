import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsOptional, IsString } from 'class-validator';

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

  @ApiPropertyOptional({ enum: ['login', 'register'], default: 'login' })
  @IsOptional()
  @IsIn(['login', 'register'])
  mode?: 'login' | 'register';

  @ApiPropertyOptional({
    description:
      'True when the user explicitly chose Student or Teacher (always true on register, or when toggled/queried on login)',
  })
  @IsOptional()
  @IsBoolean()
  explicitAccountType?: boolean;
}

export class SaveGoogleClientConfigDto {
  @ApiProperty({ example: '1234567890-abcdefg.apps.googleusercontent.com' })
  @IsString()
  clientId!: string;
}

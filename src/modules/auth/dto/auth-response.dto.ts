import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class AuthUserDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  email!: string;

  @ApiProperty()
  displayName!: string;

  @ApiProperty({ enum: ['STUDENT', 'TEACHER', 'ADMIN', 'CONTENT_EDITOR', 'REVIEWER'] })
  role!: string;

  @ApiProperty()
  targetTrack!: string;

  @ApiProperty()
  locale!: string;
}

export class AuthResponseDto {
  @ApiProperty()
  accessToken!: string;

  @ApiPropertyOptional()
  refreshToken?: string;

  @ApiPropertyOptional()
  sessionId?: string;

  @ApiProperty({ type: AuthUserDto })
  user!: AuthUserDto;

  @ApiPropertyOptional()
  isNewUser?: boolean;

  @ApiPropertyOptional()
  needsTeacherSetup?: boolean;
}

export class RefreshTokenDto {
  @ApiProperty()
  refreshToken!: string;
}

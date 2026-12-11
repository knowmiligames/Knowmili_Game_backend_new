import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class AuthUserDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  email!: string;

  @ApiProperty()
  displayName!: string;

  @ApiProperty({ enum: ['STUDENT', 'ADMIN', 'CONTENT_EDITOR'] })
  role!: string;

  @ApiProperty()
  targetTrack!: string;

  @ApiProperty()
  locale!: string;
}

export class AuthResponseDto {
  @ApiProperty()
  accessToken!: string;

  @ApiProperty({ type: AuthUserDto })
  user!: AuthUserDto;

  @ApiPropertyOptional()
  isNewUser?: boolean;
}

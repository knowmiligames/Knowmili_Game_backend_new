import { ApiProperty } from '@nestjs/swagger';

export class DependencyStatusDto {
  @ApiProperty({ enum: ['up', 'down'] })
  status!: 'up' | 'down';
}

export class HealthResponseDto {
  @ApiProperty({ enum: ['ok', 'degraded'] })
  status!: 'ok' | 'degraded';

  @ApiProperty({ example: 'knowmili-learning-backend' })
  service!: string;

  @ApiProperty({ example: '2026-12-03T06:54:25.000Z' })
  timestamp!: string;

  @ApiProperty({ type: DependencyStatusDto })
  mongodb!: DependencyStatusDto;

  @ApiProperty({ type: DependencyStatusDto })
  database!: DependencyStatusDto;

  @ApiProperty({ type: DependencyStatusDto })
  redis!: DependencyStatusDto;
}

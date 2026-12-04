import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CourseSummaryDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({ example: 'JP' })
  countryCode!: string;

  @ApiProperty()
  code!: string;

  @ApiProperty()
  slug!: string;

  @ApiProperty()
  englishName!: string;

  @ApiPropertyOptional()
  japaneseName?: string;

  @ApiPropertyOptional()
  shortDescription?: string;

  @ApiProperty()
  category!: string;

  @ApiProperty()
  level!: string;

  @ApiProperty()
  displayOrder!: number;

  @ApiProperty()
  status!: string;
}

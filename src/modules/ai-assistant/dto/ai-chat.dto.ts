import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class AiChatHistoryItemDto {
  @IsIn(['user', 'bot'])
  role!: 'user' | 'bot';

  @IsString()
  @MaxLength(1200)
  text!: string;
}

export class AiChatPageContextDto {
  @IsOptional()
  @IsString()
  @MaxLength(800)
  prompt?: string;

  @IsOptional()
  @IsString()
  @MaxLength(600)
  japaneseText?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  theoryTitle?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1600)
  theoryContent?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  explanation?: string;
}

export class AiChatRequestDto {
  @IsString()
  @MinLength(1)
  @MaxLength(1500)
  message!: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(12)
  @ValidateNested({ each: true })
  @Type(() => AiChatHistoryItemDto)
  history?: AiChatHistoryItemDto[];

  @IsOptional()
  @IsString()
  @MaxLength(300)
  currentPath?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => AiChatPageContextDto)
  context?: AiChatPageContextDto;
}

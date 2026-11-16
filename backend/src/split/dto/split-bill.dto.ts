import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsIn, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString,
  Matches, Max, MaxLength, Min, ValidateNested,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const emptyToUndefined = ({ value }: { value: unknown }) => (typeof value === 'string' && !value.trim() ? undefined : trim({ value }));

/** Largest single amount accepted: keeps every sum well inside exact whole-number range. */
export const MAX_AMOUNT = 1_000_000_000;

export const SPLIT_CATEGORIES = ['food', 'groceries', 'bills', 'rent', 'transport', 'shopping', 'health', 'travel', 'other'] as const;
export const SPLIT_SHARE_TYPES = ['EQUAL', 'EXACT'] as const;

export class SplitShareDto {
  @IsInt()
  memberId: number;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(MAX_AMOUNT)
  amount: number;
}

export class SplitPayerDto {
  @IsInt()
  memberId: number;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(MAX_AMOUNT)
  amount: number;
}

export class SplitItemDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  name: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(MAX_AMOUNT)
  amount: number;

  @IsIn(SPLIT_SHARE_TYPES)
  splitType: (typeof SPLIT_SHARE_TYPES)[number];

  /** EQUAL: the members this item is divided between */
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(50)
  @IsInt({ each: true })
  memberIds?: number[];

  /** EXACT: what each member owes for this item; must add up to its amount */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => SplitShareDto)
  shares?: SplitShareDto[];
}

export class SaveSplitExpenseDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  title: string;

  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'date must be YYYY-MM-DD' })
  date: string;

  @Transform(emptyToUndefined)
  @IsOptional()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'time must be HH:MM' })
  time?: string;

  @Transform(emptyToUndefined)
  @IsOptional()
  @IsIn(SPLIT_CATEGORIES)
  category?: (typeof SPLIT_CATEGORIES)[number];

  @Transform(emptyToUndefined)
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => SplitItemDto)
  items: SplitItemDto[];

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => SplitPayerDto)
  payers: SplitPayerDto[];
}

export class CreateSplitSettlementDto {
  @IsInt()
  fromMemberId: number;

  @IsInt()
  toMemberId: number;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(MAX_AMOUNT)
  amount: number;

  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'date must be YYYY-MM-DD' })
  date: string;

  @Transform(emptyToUndefined)
  @IsOptional()
  @IsString()
  @MaxLength(255)
  note?: string;
}

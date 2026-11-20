import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export const SPLIT_ROLES = ['OWNER', 'ADMIN', 'MEMBER'] as const;

/** The icons a group can wear. A fixed list keeps arbitrary text out of the column. */
export const GROUP_ICONS = ['🏡', '✈️', '🍕', '🛍️', '🎉', '💼', '🏖️', '🚗', '🎓'];

export class CreateSplitGroupDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  @Transform(trim)
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(10)
  currency?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  color?: string;

  @IsOptional()
  @IsIn(GROUP_ICONS)
  icon?: string;

  /** The creator's name inside this group; defaults to their account name */
  @Transform(trim)
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  displayName?: string;
}

export class UpdateSplitGroupDto {
  @Transform(trim)
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name?: string;

  @Transform(trim)
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(10)
  currency?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  color?: string;

  @IsOptional()
  @IsIn(GROUP_ICONS)
  icon?: string;

  @IsOptional()
  @IsBoolean()
  archived?: boolean;
}

export class AddSplitMemberDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  displayName: string;
}

export class UpdateSplitMemberDto {
  @Transform(trim)
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  displayName?: string;

  @IsOptional()
  @IsIn(SPLIT_ROLES)
  role?: (typeof SPLIT_ROLES)[number];
}

export class CreateSplitInviteDto {
  /** A placeholder member this link is for; omit for a link anyone can join with */
  @IsOptional()
  @IsInt()
  memberId?: number;
}

export class AcceptSplitInviteDto {
  @Transform(trim)
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  displayName?: string;
}

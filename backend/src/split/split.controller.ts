import {
  Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Patch, Post, UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser, JwtUser } from '../common/decorators/current-user.decorator';
import { SplitGroupsService } from './split-groups.service';
import { SplitInvitesService } from './split-invites.service';
import {
  AcceptSplitInviteDto, AddSplitMemberDto, CreateSplitGroupDto, CreateSplitInviteDto,
  UpdateSplitGroupDto, UpdateSplitMemberDto,
} from './dto/split.dto';

@UseGuards(JwtAuthGuard)
@Controller('split/groups')
export class SplitGroupsController {
  constructor(
    private readonly groups: SplitGroupsService,
    private readonly invites: SplitInvitesService,
  ) {}

  @Get()
  list(@CurrentUser() user: JwtUser) {
    return this.groups.list(user.sub);
  }

  @Post()
  create(@Body() dto: CreateSplitGroupDto, @CurrentUser() user: JwtUser) {
    return this.groups.create(user.sub, dto);
  }

  @Get(':groupId')
  detail(@Param('groupId', ParseIntPipe) groupId: number, @CurrentUser() user: JwtUser) {
    return this.groups.detail(groupId, user.sub);
  }

  @Patch(':groupId')
  update(@Param('groupId', ParseIntPipe) groupId: number, @Body() dto: UpdateSplitGroupDto, @CurrentUser() user: JwtUser) {
    return this.groups.update(groupId, user.sub, dto);
  }

  @Delete(':groupId')
  @HttpCode(HttpStatus.OK)
  async remove(@Param('groupId', ParseIntPipe) groupId: number, @CurrentUser() user: JwtUser) {
    await this.groups.remove(groupId, user.sub);
    return { deleted: true };
  }

  @Post(':groupId/leave')
  @HttpCode(HttpStatus.OK)
  async leave(@Param('groupId', ParseIntPipe) groupId: number, @CurrentUser() user: JwtUser) {
    await this.groups.leave(groupId, user.sub);
    return { left: true };
  }

  // ── Members ───────────────────────────────────────────────────────────

  @Post(':groupId/members')
  addMember(@Param('groupId', ParseIntPipe) groupId: number, @Body() dto: AddSplitMemberDto, @CurrentUser() user: JwtUser) {
    return this.groups.addPlaceholder(groupId, user.sub, dto);
  }

  @Patch(':groupId/members/:memberId')
  updateMember(
    @Param('groupId', ParseIntPipe) groupId: number,
    @Param('memberId', ParseIntPipe) memberId: number,
    @Body() dto: UpdateSplitMemberDto,
    @CurrentUser() user: JwtUser,
  ) {
    return this.groups.updateMember(groupId, memberId, user.sub, dto);
  }

  @Delete(':groupId/members/:memberId')
  @HttpCode(HttpStatus.OK)
  async removeMember(
    @Param('groupId', ParseIntPipe) groupId: number,
    @Param('memberId', ParseIntPipe) memberId: number,
    @CurrentUser() user: JwtUser,
  ) {
    await this.groups.removeMember(groupId, memberId, user.sub);
    return { removed: true };
  }

  // ── Invite links (managed by admins) ──────────────────────────────────

  @Get(':groupId/invites')
  listInvites(@Param('groupId', ParseIntPipe) groupId: number, @CurrentUser() user: JwtUser) {
    return this.invites.list(groupId, user.sub);
  }

  @Post(':groupId/invites')
  createInvite(@Param('groupId', ParseIntPipe) groupId: number, @Body() dto: CreateSplitInviteDto, @CurrentUser() user: JwtUser) {
    return this.invites.create(groupId, user.sub, dto);
  }

  @Delete(':groupId/invites/:inviteId')
  @HttpCode(HttpStatus.OK)
  async revokeInvite(
    @Param('groupId', ParseIntPipe) groupId: number,
    @Param('inviteId', ParseIntPipe) inviteId: number,
    @CurrentUser() user: JwtUser,
  ) {
    await this.invites.revoke(groupId, inviteId, user.sub);
    return { revoked: true };
  }
}

@Controller('split/invites')
export class SplitInvitesController {
  constructor(private readonly invites: SplitInvitesService) {}

  // Open to anyone holding the link, so the group can be shown before sign-up.
  // The code is 24 random characters; the limit stops guessing anyway.
  @Get(':code')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  preview(@Param('code') code: string) {
    return this.invites.preview(code);
  }

  @Post(':code/accept')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  accept(@Param('code') code: string, @Body() dto: AcceptSplitInviteDto, @CurrentUser() user: JwtUser) {
    return this.invites.accept(code, user.sub, dto);
  }
}

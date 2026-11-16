import { Module } from '@nestjs/common';
import { SplitAccessService } from './split-access.service';
import { SplitGroupsService } from './split-groups.service';
import { SplitInvitesService } from './split-invites.service';
import { SplitGroupsController, SplitInvitesController } from './split.controller';

// Shared groups for splitting bills. Deliberately self-contained: it imports
// no finance module, so a group can never reach a member's wallets or records.
@Module({
  controllers: [SplitGroupsController, SplitInvitesController],
  providers: [SplitAccessService, SplitGroupsService, SplitInvitesService],
})
export class SplitModule {}

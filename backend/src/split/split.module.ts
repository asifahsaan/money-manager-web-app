import { Module } from '@nestjs/common';
import { SplitAccessService } from './split-access.service';
import { SplitGroupsService } from './split-groups.service';
import { SplitInvitesService } from './split-invites.service';
import { SplitGroupsController, SplitInvitesController } from './split.controller';
import { SplitBillsController } from './split-bills.controller';
import { SplitLedgerService } from './split-ledger.service';
import { SplitActivityService } from './split-activity.service';
import { SplitExpensesService } from './split-expenses.service';
import { SplitSettlementsService } from './split-settlements.service';

// Shared groups for splitting bills. Deliberately self-contained: it imports
// no finance module, so a group can never reach a member's wallets or records.
@Module({
  controllers: [SplitGroupsController, SplitInvitesController, SplitBillsController],
  providers: [
    SplitAccessService,
    SplitGroupsService,
    SplitInvitesService,
    SplitLedgerService,
    SplitActivityService,
    SplitExpensesService,
    SplitSettlementsService,
  ],
})
export class SplitModule {}

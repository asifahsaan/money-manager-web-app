import {
  Body, Controller, DefaultValuePipe, Delete, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Patch, Post, Query, UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser, JwtUser } from '../common/decorators/current-user.decorator';
import { SplitExpensesService } from './split-expenses.service';
import { SplitSettlementsService } from './split-settlements.service';
import { SplitLedgerService } from './split-ledger.service';
import { SplitActivityService } from './split-activity.service';
import { CreateSplitSettlementDto, SaveSplitExpenseDto } from './dto/split-bill.dto';

// Bills, payments, balances and the activity log of one group.
@UseGuards(JwtAuthGuard)
@Controller('split/groups/:groupId')
export class SplitBillsController {
  constructor(
    private readonly expenses: SplitExpensesService,
    private readonly settlements: SplitSettlementsService,
    private readonly ledger: SplitLedgerService,
    private readonly activity: SplitActivityService,
  ) {}

  @Get('expenses')
  listExpenses(@Param('groupId', ParseIntPipe) groupId: number, @CurrentUser() user: JwtUser) {
    return this.expenses.list(groupId, user.sub);
  }

  @Post('expenses')
  createExpense(@Param('groupId', ParseIntPipe) groupId: number, @Body() dto: SaveSplitExpenseDto, @CurrentUser() user: JwtUser) {
    return this.expenses.create(groupId, user.sub, dto);
  }

  @Get('expenses/:expenseId')
  expense(
    @Param('groupId', ParseIntPipe) groupId: number,
    @Param('expenseId', ParseIntPipe) expenseId: number,
    @CurrentUser() user: JwtUser,
  ) {
    return this.expenses.detail(groupId, expenseId, user.sub);
  }

  // A whole-bill save: the form always sends the complete bill
  @Patch('expenses/:expenseId')
  updateExpense(
    @Param('groupId', ParseIntPipe) groupId: number,
    @Param('expenseId', ParseIntPipe) expenseId: number,
    @Body() dto: SaveSplitExpenseDto,
    @CurrentUser() user: JwtUser,
  ) {
    return this.expenses.update(groupId, expenseId, user.sub, dto);
  }

  @Delete('expenses/:expenseId')
  @HttpCode(HttpStatus.OK)
  async removeExpense(
    @Param('groupId', ParseIntPipe) groupId: number,
    @Param('expenseId', ParseIntPipe) expenseId: number,
    @CurrentUser() user: JwtUser,
  ) {
    await this.expenses.remove(groupId, expenseId, user.sub);
    return { deleted: true };
  }

  @Get('settlements')
  listSettlements(@Param('groupId', ParseIntPipe) groupId: number, @CurrentUser() user: JwtUser) {
    return this.settlements.list(groupId, user.sub);
  }

  @Post('settlements')
  createSettlement(@Param('groupId', ParseIntPipe) groupId: number, @Body() dto: CreateSplitSettlementDto, @CurrentUser() user: JwtUser) {
    return this.settlements.create(groupId, user.sub, dto);
  }

  @Delete('settlements/:settlementId')
  @HttpCode(HttpStatus.OK)
  async removeSettlement(
    @Param('groupId', ParseIntPipe) groupId: number,
    @Param('settlementId', ParseIntPipe) settlementId: number,
    @CurrentUser() user: JwtUser,
  ) {
    await this.settlements.remove(groupId, settlementId, user.sub);
    return { deleted: true };
  }

  @Get('balances')
  balances(@Param('groupId', ParseIntPipe) groupId: number, @CurrentUser() user: JwtUser) {
    return this.ledger.balances(groupId, user.sub);
  }

  @Get('balances/pair')
  pair(
    @Param('groupId', ParseIntPipe) groupId: number,
    @Query('a', ParseIntPipe) a: number,
    @Query('b', ParseIntPipe) b: number,
    @CurrentUser() user: JwtUser,
  ) {
    return this.ledger.pairLedger(groupId, user.sub, a, b);
  }

  @Get('activity')
  listActivity(
    @Param('groupId', ParseIntPipe) groupId: number,
    @Query('limit', new DefaultValuePipe(100), ParseIntPipe) limit: number,
    @CurrentUser() user: JwtUser,
  ) {
    return this.activity.list(groupId, user.sub, limit);
  }

  @Post('activity/seen')
  @HttpCode(HttpStatus.OK)
  async seen(@Param('groupId', ParseIntPipe) groupId: number, @CurrentUser() user: JwtUser) {
    await this.activity.markSeen(groupId, user.sub);
    return { seen: true };
  }
}

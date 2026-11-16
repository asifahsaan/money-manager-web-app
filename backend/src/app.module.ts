import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { AccountsModule } from './accounts/accounts.module';
import { CategoriesModule } from './categories/categories.module';
import { WalletsModule } from './wallets/wallets.module';
import { TransactionsModule } from './transactions/transactions.module';
import { StatisticsModule } from './statistics/statistics.module';
import { BudgetsModule } from './budgets/budgets.module';
import { GoalsModule } from './goals/goals.module';
import { DebtsModule } from './debts/debts.module';
import { RecurringsModule } from './recurrings/recurrings.module';
import { AdminModule } from './admin/admin.module';
import { StatementsModule } from './statements/statements.module';
import { TaxReportModule } from './tax-report/tax-report.module';
import { InsightsModule } from './insights/insights.module';
import { AuditModule } from './audit/audit.module';
import { SplitModule } from './split/split.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    // Per-IP request budget; auth endpoints set stricter limits with @Throttle
    ThrottlerModule.forRoot([{ name: 'default', ttl: 60_000, limit: 300 }]),
    PrismaModule,
    AuthModule,
    UsersModule,
    AccountsModule,
    CategoriesModule,
    WalletsModule,
    TransactionsModule,
    StatisticsModule,
    BudgetsModule,
    GoalsModule,
    DebtsModule,
    RecurringsModule,
    AdminModule,
    StatementsModule,
    TaxReportModule,
    InsightsModule,
    AuditModule,
    SplitModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}

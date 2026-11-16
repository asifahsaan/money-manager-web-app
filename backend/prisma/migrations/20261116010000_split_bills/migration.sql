-- Split module, phase 2: bills, their items, payers and shares, payments between members, and the activity log
-- CreateEnum
CREATE TYPE "SplitShareType" AS ENUM ('EQUAL', 'EXACT');

-- CreateTable
CREATE TABLE "split_expenses" (
    "id" SERIAL NOT NULL,
    "groupId" INTEGER NOT NULL,
    "title" VARCHAR(150) NOT NULL,
    "totalAmount" DECIMAL(18,2) NOT NULL,
    "date" DATE NOT NULL,
    "time" VARCHAR(5),
    "category" VARCHAR(30),
    "note" TEXT,
    "createdByMemberId" INTEGER NOT NULL,
    "updatedByMemberId" INTEGER,
    "deletedAt" TIMESTAMP(3),
    "deletedByMemberId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "split_expenses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "split_expense_items" (
    "id" SERIAL NOT NULL,
    "expenseId" INTEGER NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "splitType" "SplitShareType" NOT NULL DEFAULT 'EQUAL',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "split_expense_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "split_expense_payers" (
    "id" SERIAL NOT NULL,
    "expenseId" INTEGER NOT NULL,
    "memberId" INTEGER NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,

    CONSTRAINT "split_expense_payers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "split_shares" (
    "id" SERIAL NOT NULL,
    "itemId" INTEGER NOT NULL,
    "memberId" INTEGER NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,

    CONSTRAINT "split_shares_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "split_settlements" (
    "id" SERIAL NOT NULL,
    "groupId" INTEGER NOT NULL,
    "fromMemberId" INTEGER NOT NULL,
    "toMemberId" INTEGER NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "date" DATE NOT NULL,
    "note" VARCHAR(255),
    "createdByMemberId" INTEGER NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "deletedByMemberId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "split_settlements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "split_activity" (
    "id" SERIAL NOT NULL,
    "groupId" INTEGER NOT NULL,
    "actorMemberId" INTEGER NOT NULL,
    "entity" VARCHAR(20) NOT NULL,
    "entityId" INTEGER NOT NULL,
    "action" VARCHAR(20) NOT NULL,
    "summary" TEXT NOT NULL,
    "balanceNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "split_activity_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "split_expenses_groupId_deletedAt_date_idx" ON "split_expenses"("groupId", "deletedAt", "date");

-- CreateIndex
CREATE INDEX "split_expense_items_expenseId_idx" ON "split_expense_items"("expenseId");

-- CreateIndex
CREATE INDEX "split_expense_payers_expenseId_idx" ON "split_expense_payers"("expenseId");

-- CreateIndex
CREATE INDEX "split_expense_payers_memberId_idx" ON "split_expense_payers"("memberId");

-- CreateIndex
CREATE INDEX "split_shares_itemId_idx" ON "split_shares"("itemId");

-- CreateIndex
CREATE INDEX "split_shares_memberId_idx" ON "split_shares"("memberId");

-- CreateIndex
CREATE INDEX "split_settlements_groupId_deletedAt_idx" ON "split_settlements"("groupId", "deletedAt");

-- CreateIndex
CREATE INDEX "split_activity_groupId_createdAt_idx" ON "split_activity"("groupId", "createdAt");

-- CreateIndex
CREATE INDEX "split_activity_entity_entityId_idx" ON "split_activity"("entity", "entityId");

-- AddForeignKey
ALTER TABLE "split_expenses" ADD CONSTRAINT "split_expenses_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "split_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "split_expense_items" ADD CONSTRAINT "split_expense_items_expenseId_fkey" FOREIGN KEY ("expenseId") REFERENCES "split_expenses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "split_expense_payers" ADD CONSTRAINT "split_expense_payers_expenseId_fkey" FOREIGN KEY ("expenseId") REFERENCES "split_expenses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "split_expense_payers" ADD CONSTRAINT "split_expense_payers_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "split_group_members"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "split_shares" ADD CONSTRAINT "split_shares_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "split_expense_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "split_shares" ADD CONSTRAINT "split_shares_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "split_group_members"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "split_settlements" ADD CONSTRAINT "split_settlements_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "split_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "split_settlements" ADD CONSTRAINT "split_settlements_fromMemberId_fkey" FOREIGN KEY ("fromMemberId") REFERENCES "split_group_members"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "split_settlements" ADD CONSTRAINT "split_settlements_toMemberId_fkey" FOREIGN KEY ("toMemberId") REFERENCES "split_group_members"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "split_activity" ADD CONSTRAINT "split_activity_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "split_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;


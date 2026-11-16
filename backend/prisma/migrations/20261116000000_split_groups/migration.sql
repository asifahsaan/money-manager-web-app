-- Split module, phase 1: shared groups, their members and invite links
-- CreateEnum
CREATE TYPE "SplitRole" AS ENUM ('OWNER', 'ADMIN', 'MEMBER');

-- CreateEnum
CREATE TYPE "SplitMemberStatus" AS ENUM ('ACTIVE', 'LEFT', 'REMOVED');

-- CreateTable
CREATE TABLE "split_groups" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "currency" VARCHAR(10) NOT NULL DEFAULT 'Rs.',
    "color" VARCHAR(20),
    "createdByUserId" INTEGER,
    "archived" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "split_groups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "split_group_members" (
    "id" SERIAL NOT NULL,
    "groupId" INTEGER NOT NULL,
    "userId" INTEGER,
    "displayName" VARCHAR(100) NOT NULL,
    "role" "SplitRole" NOT NULL DEFAULT 'MEMBER',
    "status" "SplitMemberStatus" NOT NULL DEFAULT 'ACTIVE',
    "joinedAt" TIMESTAMP(3),
    "lastSeenAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "split_group_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "split_invites" (
    "id" SERIAL NOT NULL,
    "groupId" INTEGER NOT NULL,
    "code" VARCHAR(40) NOT NULL,
    "memberId" INTEGER,
    "createdByMemberId" INTEGER,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "usedByUserId" INTEGER,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "split_invites_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "split_group_members_groupId_status_idx" ON "split_group_members"("groupId", "status");

-- CreateIndex
CREATE INDEX "split_group_members_userId_idx" ON "split_group_members"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "split_invites_code_key" ON "split_invites"("code");

-- CreateIndex
CREATE INDEX "split_invites_groupId_idx" ON "split_invites"("groupId");

-- CreateIndex
CREATE INDEX "split_invites_memberId_idx" ON "split_invites"("memberId");

-- AddForeignKey
ALTER TABLE "split_groups" ADD CONSTRAINT "split_groups_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "split_group_members" ADD CONSTRAINT "split_group_members_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "split_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "split_group_members" ADD CONSTRAINT "split_group_members_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "split_invites" ADD CONSTRAINT "split_invites_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "split_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "split_invites" ADD CONSTRAINT "split_invites_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "split_group_members"("id") ON DELETE CASCADE ON UPDATE CASCADE;


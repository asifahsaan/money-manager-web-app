-- Automatic recurring entries used to be titled "Recurring: WEEKLY" and the like.
-- Clear that placeholder so they show their category name instead.
UPDATE "transactions" SET "description" = NULL
WHERE "description" ~ '^Recurring: (DAILY|WEEKLY|MONTHLY|YEARLY|CUSTOM)$';

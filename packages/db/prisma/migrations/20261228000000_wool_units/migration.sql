-- Keep the existing column for body weight. Start wool at the account's previous setting.
ALTER TABLE "AccountSettings" ADD COLUMN "woolImperial" BOOLEAN NOT NULL DEFAULT false;
UPDATE "AccountSettings" SET "woolImperial" = true WHERE "imperial";

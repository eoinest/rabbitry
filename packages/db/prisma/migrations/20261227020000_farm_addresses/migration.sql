ALTER TABLE "AccountSettings"
    ADD COLUMN "farmName" TEXT NOT NULL DEFAULT '',
    ADD COLUMN "farmAddress" TEXT NOT NULL DEFAULT '',
    ADD COLUMN "additionalAddresses" TEXT[] NOT NULL DEFAULT '{}';

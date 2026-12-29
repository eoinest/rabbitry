CREATE TABLE "Account" (
    "ownerId" TEXT PRIMARY KEY,
    "id" TEXT NOT NULL UNIQUE,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "picture" TEXT
);

-- Keep the same public account IDs used on cage labels. Where a Google
-- profile has already expired, keep the owner searchable by ID or farm.
INSERT INTO "Account" ("ownerId", "id", "name", "email", "picture")
SELECT DISTINCT ON ("ownerId") "ownerId",
       left(encode(sha256(convert_to('rabbitry:user:' || "ownerId", 'UTF8')), 'hex'), 32),
       coalesce("name", ''), coalesce("email", ''), "picture"
FROM (
    SELECT "ownerId" FROM "Herd"
    UNION SELECT "ownerId" FROM "AccountSettings"
    UNION SELECT "ownerId" FROM "Session"
) owners LEFT JOIN "Session" USING ("ownerId")
ORDER BY "ownerId", "expiresAt" DESC;

CREATE TABLE "AdminAccess" (
    "id" UUID PRIMARY KEY,
    "sessionHash" TEXT UNIQUE,
    "actorId" TEXT NOT NULL,
    "targetId" TEXT NOT NULL REFERENCES "Account" ("id") ON UPDATE CASCADE,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "endedAt" TIMESTAMP(3)
);

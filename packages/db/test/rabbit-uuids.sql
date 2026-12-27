-- Run with psql -X -f packages/db/test/rabbit-uuids.sql against a test database.
\set ON_ERROR_STOP on
BEGIN;
CREATE TEMP TABLE "Herd" (
    "ownerId" text PRIMARY KEY,
    "version" integer DEFAULT 7,
    "data" jsonb NOT NULL,
    "updatedAt" timestamp DEFAULT '2026-01-01'
);
INSERT INTO "Herd" ("ownerId", "data") VALUES
('a', '{
  "rabbits":[
    {"id":"1","sireId":"","damId":"missing","notes":"unchanged"},
    {"id":"A/B","sireId":"1","damId":"A/B"}
  ],
  "litters":[{"id":"1","sireId":"1","damId":"A/B"}],
  "wool":[{"id":"1","rabbitId":"A/B"},{"id":"2","rabbitId":"-1"}],
  "originalXml":"<ExportedData/>","highestDeletedRabbitId":42
}'),
('b', '{"rabbits":[{"id":"1","sireId":"","damId":""}],"litters":[],"wool":[]}'),
('c', '{"rabbits":[],"litters":[],"wool":[],"highestDeletedRabbitId":1}');

\ir ../prisma/migrations/20261226010000_rabbit_uuids/migration.sql

DO $$
DECLARE
    a jsonb := (SELECT data FROM "Herd" WHERE "ownerId" = 'a');
    b jsonb := (SELECT data FROM "Herd" WHERE "ownerId" = 'b');
    sire uuid := a #>> '{rabbits,0,id}';
    dam uuid := a #>> '{rabbits,1,id}';
BEGIN
    ASSERT sire <> dam AND sire <> (b #>> '{rabbits,0,id}')::uuid;
    ASSERT a #>> '{rabbits,0,xmlId}' = '1' AND a #>> '{rabbits,1,xmlId}' = 'A/B';
    ASSERT (b #> '{rabbits,0}') - 'id' = '{"sireId":"","damId":""}'::jsonb;
    ASSERT a #>> '{rabbits,0,notes}' = 'unchanged' AND a->>'originalXml' = '<ExportedData/>';
    ASSERT a #>> '{rabbits,0,sireId}' = '' AND a #>> '{rabbits,0,damId}' = 'missing';
    ASSERT a #>> '{rabbits,1,sireId}' = sire::text AND a #>> '{rabbits,1,damId}' = dam::text;
    ASSERT a #>> '{litters,0,sireId}' = sire::text AND a #>> '{litters,0,damId}' = dam::text;
    ASSERT a #>> '{wool,0,rabbitId}' = dam::text AND a #>> '{wool,1,rabbitId}' = '-1';
    ASSERT a #>> '{litters,0,id}' = '1' AND a #>> '{wool,0,id}' = '1';
    ASSERT b->'litters' = '[]' AND b->'wool' = '[]';
    ASSERT (SELECT bool_and(version = 8 AND NOT data ? 'highestDeletedRabbitId') FROM "Herd");
END $$;
ROLLBACK;

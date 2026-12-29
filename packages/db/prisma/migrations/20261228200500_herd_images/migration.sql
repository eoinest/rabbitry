-- Keep server-owned image references outside client-editable herd data.
ALTER TABLE "Herd" ADD COLUMN "images" JSONB NOT NULL DEFAULT '[]';

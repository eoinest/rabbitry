-- Generate one mapping per herd. The same imported key may occur in many accounts.
-- Only herds with retained XML need the original CID for export.
UPDATE "Herd" AS h
SET "data" = (
    WITH mapping AS MATERIALIZED (
        SELECT jsonb_object_agg(r->>'id', gen_random_uuid()) AS ids
        FROM jsonb_array_elements(h."data"->'rabbits') AS r
    )
    SELECT (h."data" - 'highestDeletedRabbitId') || jsonb_build_object(
        'rabbits', COALESCE((
            SELECT jsonb_agg(
                (r - 'xmlId') || jsonb_build_object(
                    'id', ids->(r->>'id'),
                    'sireId', COALESCE(ids->(r->>'sireId'), r->'sireId'),
                    'damId', COALESCE(ids->(r->>'damId'), r->'damId')
                ) || CASE WHEN h."data"->>'originalXml' <> ''
                    THEN jsonb_build_object('xmlId', r->'id')
                    ELSE '{}'::jsonb END
                ORDER BY pos
            )
            FROM jsonb_array_elements(h."data"->'rabbits') WITH ORDINALITY AS rabbits(r, pos)
        ), '[]'::jsonb),
        'litters', COALESCE((
            SELECT jsonb_agg(l || jsonb_build_object(
                'sireId', COALESCE(ids->(l->>'sireId'), l->'sireId'),
                'damId', COALESCE(ids->(l->>'damId'), l->'damId')
            ) ORDER BY pos)
            FROM jsonb_array_elements(h."data"->'litters') WITH ORDINALITY AS litters(l, pos)
        ), '[]'::jsonb),
        'wool', COALESCE((
            SELECT jsonb_agg(w || jsonb_build_object(
                'rabbitId', COALESCE(ids->(w->>'rabbitId'), w->'rabbitId')
            ) ORDER BY pos)
            FROM jsonb_array_elements(h."data"->'wool') WITH ORDINALITY AS wool(w, pos)
        ), '[]'::jsonb)
    )
    FROM mapping
),
-- Force clients holding pre-migration IDs to reload before saving.
"version" = h."version" + 1,
"updatedAt" = CURRENT_TIMESTAMP AT TIME ZONE 'UTC'
WHERE jsonb_array_length(h."data"->'rabbits') > 0 OR h."data" ? 'highestDeletedRabbitId';

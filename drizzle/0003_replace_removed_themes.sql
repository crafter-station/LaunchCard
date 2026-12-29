UPDATE "placements"
SET "style" = jsonb_set("style", '{theme}', '"marble"')
WHERE "style"->>'theme' IN ('aurora', 'glass', 'blueprint');

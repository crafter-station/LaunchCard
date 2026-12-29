UPDATE "placements"
SET "style" = jsonb_set("style", '{theme}', '"liftoff"')
WHERE "style"->>'theme' = 'bauhaus';

import { type SQL, sql } from "drizzle-orm";
import { placements, settings } from "@/lib/db/schema";

export const visibleForPlacementSql: SQL = sql`
  ${settings.isPaused} = false
  and ${placements.isActive} = true
  and l.status = 'published'
  and not exists (
    select 1
    from launch_placement_exclusions e
    where e.placement_id = ${placements.id}
      and e.launch_id = l.id
  )
  and (
    ${placements.mode} = 'auto'
    or exists (
      select 1
      from placement_launches pl
      where pl.placement_id = ${placements.id}
        and pl.launch_id = l.id
    )
  )
`;

export function notExpiredLaunchSql(nowIso: string): SQL {
  return sql`
    l.launch_at + (
      (${settings.liveHours} + coalesce(l.recap_hours, ${settings.recapHours}))
      * interval '1 hour'
    ) > ${nowIso}::timestamptz
  `;
}

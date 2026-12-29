import {
  type ActionAPIContext,
  ActionError,
  defineAction,
} from "astro:actions";
import { AI_GATEWAY_API_KEY } from "astro:env/server";
import { z } from "astro/zod";
import {
  LaunchError,
  launchInput,
  saveLaunch,
  setLaunchStatus,
} from "@/features/launches/launches";
import {
  PlacementError,
  placementInput,
  savePlacement,
} from "@/features/placements/placements";
import { settingsInput, updateSettings } from "@/features/settings/settings";
import { addMember, memberInput, removeMember } from "@/features/team/members";
import { db } from "@/lib/db/client";
import { purgeLaunches } from "@/lib/public-cache";
import { translateTagline } from "@/lib/translate";

function requireMember({ locals }: ActionAPIContext) {
  if (!locals.member) throw new ActionError({ code: "UNAUTHORIZED" });
  return locals.member.email;
}

async function reportConflicts<T>(run: () => Promise<T>) {
  try {
    return await run();
  } catch (error) {
    if (error instanceof LaunchError || error instanceof PlacementError) {
      throw new ActionError({ code: "CONFLICT", message: error.message });
    }
    throw error;
  }
}

export const server = {
  team: {
    add: defineAction({
      accept: "form",
      input: memberInput,
      handler: async ({ email }, context) => {
        await addMember(db, email, requireMember(context));
      },
    }),
    remove: defineAction({
      accept: "form",
      input: memberInput,
      handler: async ({ email }, context) => {
        if (!(await removeMember(db, email, requireMember(context)))) {
          throw new ActionError({
            code: "CONFLICT",
            message: "No se pudo quitar a ese miembro.",
          });
        }
      },
    }),
  },
  settings: {
    update: defineAction({
      accept: "form",
      input: settingsInput,
      handler: async (input, context) => {
        requireMember(context);
        await updateSettings(db, input);
        await purgeLaunches(context.cache);
      },
    }),
  },
  launches: {
    translate: defineAction({
      accept: "form",
      input: z.object({ text: z.string().trim().min(1).max(120) }),
      handler: async ({ text }, context) => {
        requireMember(context);
        if (!AI_GATEWAY_API_KEY) {
          throw new ActionError({ code: "NOT_IMPLEMENTED" });
        }
        return { text: await translateTagline(text, AI_GATEWAY_API_KEY) };
      },
    }),
    save: defineAction({
      accept: "form",
      input: launchInput.extend({ id: z.uuid().optional() }),
      handler: async ({ id, ...input }, context) => {
        const actor = requireMember(context);
        const launchId = await reportConflicts(() =>
          saveLaunch(db, id ?? null, input, actor),
        );
        await purgeLaunches(context.cache);
        return { id: launchId };
      },
    }),
    setStatus: defineAction({
      accept: "form",
      input: z.object({
        id: z.uuid(),
        status: z.enum(["draft", "published", "paused"]),
      }),
      handler: async ({ id, status }, context) => {
        requireMember(context);
        await reportConflicts(() => setLaunchStatus(db, id, status));
        await purgeLaunches(context.cache);
      },
    }),
  },
  placements: {
    save: defineAction({
      accept: "form",
      input: placementInput.extend({ id: z.uuid().optional() }),
      handler: async ({ id, ...input }, context) => {
        requireMember(context);
        const placementId = await reportConflicts(() =>
          savePlacement(db, id ?? null, input),
        );
        await purgeLaunches(context.cache);
        return { id: placementId };
      },
    }),
  },
};

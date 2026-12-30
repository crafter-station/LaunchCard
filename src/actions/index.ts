import {
  type ActionAPIContext,
  ActionError,
  defineAction,
} from "astro:actions";
import { z } from "astro/zod";
import {
  deletePlacement,
  PlacementError,
  placementInput,
  savePlacement,
} from "@/features/placements/placements";
import { settingsInput, updateSettings } from "@/features/settings/settings";
import { db } from "@/lib/db/client";
import { purgeLaunches } from "@/lib/public-cache";

function requireMember({ locals }: ActionAPIContext) {
  if (!locals.member) throw new ActionError({ code: "UNAUTHORIZED" });
}

async function reportConflicts<T>(run: () => Promise<T>) {
  try {
    return await run();
  } catch (error) {
    if (error instanceof PlacementError) {
      throw new ActionError({ code: "CONFLICT", message: error.message });
    }
    throw error;
  }
}

export const server = {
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
  placements: {
    remove: defineAction({
      accept: "form",
      input: z.object({ id: z.uuid() }),
      handler: async ({ id }, context) => {
        requireMember(context);
        await reportConflicts(() => deletePlacement(db, id));
        await purgeLaunches(context.cache);
      },
    }),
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

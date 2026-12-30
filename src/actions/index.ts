import {
  type ActionAPIContext,
  ActionError,
  defineAction,
} from "astro:actions";
import { GEMINI_API_KEY } from "astro:env/server";
import { LOCALES } from "@launch-card/core";
import { z } from "astro/zod";
import {
  deleteLaunch,
  LaunchError,
  launchInput,
  saveLaunch,
  setLaunchStatus,
} from "@/features/launches/launches";
import { MediaError, storeImage } from "@/features/media/media";
import { importSite } from "@/features/media/site-import";
import {
  deletePlacement,
  PlacementError,
  placementInput,
  savePlacement,
} from "@/features/placements/placements";
import { settingsInput, updateSettings } from "@/features/settings/settings";
import { addMember, memberInput, removeMember } from "@/features/team/members";
import { isClerkEnabled } from "@/lib/auth/guard";
import { db } from "@/lib/db/client";
import { purgeLaunches } from "@/lib/public-cache";
import { translateTagline } from "@/lib/translate";
import { httpsUrl } from "@/lib/validation";

function requireMember({ locals }: ActionAPIContext) {
  if (!locals.member) throw new ActionError({ code: "UNAUTHORIZED" });
  return locals.member.email;
}

function requireLocalTeam(context: ActionAPIContext) {
  if (isClerkEnabled) throw new ActionError({ code: "FORBIDDEN" });
  return requireMember(context);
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
        await addMember(db, email, requireLocalTeam(context));
      },
    }),
    remove: defineAction({
      accept: "form",
      input: memberInput,
      handler: async ({ email }, context) => {
        if (!(await removeMember(db, email, requireLocalTeam(context)))) {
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
    uploadImage: defineAction({
      accept: "form",
      input: z.object({ kind: z.enum(["logo", "cover"]), file: z.file() }),
      handler: async ({ kind, file }, context) => {
        requireMember(context);
        try {
          const bytes = new Uint8Array(await file.arrayBuffer());
          return { url: await storeImage(db, bytes, kind) };
        } catch (error) {
          if (!(error instanceof MediaError)) throw error;
          throw new ActionError({ code: "CONFLICT", message: error.message });
        }
      },
    }),
    importSite: defineAction({
      accept: "form",
      input: z.object({ url: httpsUrl }),
      handler: async ({ url }, context) => {
        requireMember(context);
        try {
          return await importSite(db, url);
        } catch (error) {
          console.error("Site import failed", error);
          throw new ActionError({
            code: "CONFLICT",
            message: "No se pudo leer esa web. Completa los datos a mano.",
          });
        }
      },
    }),
    translate: defineAction({
      accept: "form",
      input: z.object({
        text: z.string().trim().min(1).max(120),
        to: z.enum(LOCALES),
      }),
      handler: async ({ text, to }, context) => {
        requireMember(context);
        if (!GEMINI_API_KEY) {
          throw new ActionError({ code: "NOT_IMPLEMENTED" });
        }
        return { text: await translateTagline(text, to, GEMINI_API_KEY) };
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
    remove: defineAction({
      accept: "form",
      input: z.object({ id: z.uuid() }),
      handler: async ({ id }, context) => {
        requireMember(context);
        await reportConflicts(() => deleteLaunch(db, id));
        await purgeLaunches(context.cache);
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

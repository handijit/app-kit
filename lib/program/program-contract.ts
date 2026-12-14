import { defineContract } from "@handijitcom/electron";
import { z } from "zod";

/** A backup file as a page lists it (its path stays in main). */
const backupEntrySchema = z.object({
  fileName: z.string(),
  kind: z.enum(["automatic", "manual", "before-restore", "before-reset"]),
  size: z.number(),
  createdAt: z.number(),
});

/** The backup settings a page edits (ORTAK section 12). */
const backupSettingsSchema = z.object({
  autoEnabled: z.boolean().default(true),
  keepAuto: z.number().int().min(1).max(365).default(14),
  extraFolder: z.string().nullable().default(null),
  lastAutoAt: z.number().nullable().default(null),
  extraFolderError: z.string().nullable().default(null),
});

/**
 * Main's channels of a program (ELECTRON_APP section 6), beside the session's, the updater's and
 * the subscription's: a page's operation passed on to the data process, the program's
 * identity, the trial's counters, a restart and the backup (ORTAK section 12).
 */
const PROGRAM_CONTRACT = defineContract({
  invoke: {
    "program:invoke": {
      input: z.object({
        channel: z.string().min(1).max(200),
        input: z.unknown(),
      }),
      output: z.unknown(),
    },
    "program:info": {
      output: z.object({
        name: z.string(),
        product: z.string(),
        version: z.string(),
        addons: z.array(z.string()),
      }),
    },
    "program:trial": {
      output: z.array(
        z.object({
          key: z.string(),
          label: z.string(),
          used: z.number().int(),
          max: z.number().int(),
        })
      ),
    },
    "program:restart": { output: z.boolean() },
    "backup:list": { output: z.array(backupEntrySchema) },
    "backup:create": { output: backupEntrySchema },
    "backup:restore": {
      input: z.object({ fileName: z.string().min(1).optional() }),
      output: z.object({ restored: z.boolean() }),
    },
    "backup:settings": { output: backupSettingsSchema },
    "backup:save-settings": {
      input: z.object({
        autoEnabled: z.boolean().optional(),
        keepAuto: z.number().int().min(1).max(365).optional(),
        extraFolder: z.literal(null).optional(),
      }),
      output: backupSettingsSchema,
    },
    "backup:choose-folder": { output: backupSettingsSchema },
  },
  events: {},
});

export { backupSettingsSchema, PROGRAM_CONTRACT };

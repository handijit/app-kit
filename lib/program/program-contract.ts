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

/** A document's page in millimetres: A4 (210 × 297) unless given (an 80 mm receipt, a label). */
const pageSize = {
  widthMm: z.number().positive().max(2000).default(210),
  heightMm: z.number().positive().max(5000).default(297),
};

/** A document to print: doc-template's HTML, the job's title, the page. */
const documentPrintSchema = z.object({
  html: z.string().min(1).max(5_000_000),
  title: z.string().min(1).max(200),
  ...pageSize,
});

/** A document to save as a PDF: the same and the suggested file name. */
const documentPdfSchema = documentPrintSchema.extend({
  /** The window's title while it renders; default the file name. */
  title: z.string().min(1).max(200).optional(),
  fileName: z.string().min(1).max(120),
});

/** The optional features turned on, per company (null: never switched, the defaults hold). */
const featuresSchema = z.object({
  features: z.array(z.string()).nullable().default(null),
});

/** What the user has seen and closed, per installation. */
const seenSchema = z.object({ seen: z.array(z.string()).default([]) });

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
    "program:features": { output: z.array(z.string()).nullable() },
    "program:set-feature": {
      input: z.object({ id: z.string().min(1).max(60), isOn: z.boolean() }),
      output: z.array(z.string()),
    },
    "program:seen": { output: z.array(z.string()) },
    "program:mark-seen": {
      input: z.object({ key: z.string().min(1).max(120) }),
      output: z.array(z.string()),
    },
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
    "document:print": {
      input: documentPrintSchema,
      output: z.object({ printed: z.boolean(), error: z.string().nullable() }),
    },
    "document:save-pdf": {
      input: documentPdfSchema,
      output: z.object({
        fileName: z.string().nullable(),
        error: z.string().nullable(),
      }),
    },
    // 2.4: the preview's one-time address (hd-doc://preview/<token>), the document's own policy.
    "document:preview": {
      input: z.object({ html: z.string().max(20_000_000) }),
      output: z.object({ url: z.string() }),
    },
  },
  events: {},
});

export {
  backupSettingsSchema,
  documentPdfSchema,
  documentPrintSchema,
  featuresSchema,
  PROGRAM_CONTRACT,
  seenSchema,
};

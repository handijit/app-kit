import { TEXT_SIZES, WHATSAPP_TEXT_MAX } from "@handijitcom/app-kit";
import { defineContract } from "@handijitcom/electron";
import { z } from "zod";

/** A backup file as a page lists it (its path stays in main). */
const backupEntrySchema = z.object({
  fileName: z.string(),
  kind: z.enum(["automatic", "manual", "before-restore", "before-reset"]),
  size: z.number(),
  createdAt: z.number(),
  // 7.6: the files the data refers to that this backup could not take.
  missing: z.array(z.string()).optional(),
});

/** Why a backup's step did not happen, in the sentence the user reads. */
const backupRefusalSchema = z.object({ code: z.string(), message: z.string() });

/** The backup settings a page edits (ORTAK section 12). */
const backupSettingsSchema = z.object({
  autoEnabled: z.boolean().default(true),
  keepAuto: z.number().int().min(1).max(365).default(14),
  extraFolder: z.string().nullable().default(null),
  lastAutoAt: z.number().nullable().default(null),
  extraFolderError: z.string().nullable().default(null),
  missing: z.array(z.string()).readonly().default([]),
});

/**
 * A document's page in millimetres: A4's width unless given; without a height, A4's for a sheet
 * and the content's for a receipt roll (`pageOf`).
 */
const pageSize = {
  widthMm: z.number().positive().max(2000).default(210),
  heightMm: z.number().positive().max(5000).optional(),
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

/**
 * A chat opened in WhatsApp with a ready text (the user sends it; the program sends nothing): the
 * person's phone as it is kept and the text.
 */
const whatsAppSchema = z.object({
  phone: z.string().min(1).max(40),
  text: z.string().min(1).max(WHATSAPP_TEXT_MAX),
});

/** An output of a record as main renders or saves it. */
const outputItemSchema = z.object({
  output: z.string().min(1),
  record: z.string().min(1),
  layout: z.string().min(1).optional(),
  params: z.record(z.string(), z.unknown()).optional(),
});

/** The most records merged into one document. */
const MAX_MERGED = 500;

const savedFileSchema = z.object({
  fileName: z.string().nullable(),
  error: z.string().nullable(),
});

/** Where an encrypted program's key and data stand (7.5); `off`: the data is not encrypted. */
const encryptionStateSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("off") }),
  z.object({
    status: z.literal("ready"),
    isMemoryLow: z.boolean(),
    room: z
      .object({
        percent: z.number(),
        monthsLeft: z.number().nullable(),
      })
      .optional(),
  }),
  z.object({ status: z.literal("new-code"), recoveryCode: z.string() }),
  z.object({ status: z.literal("needs-code") }),
  z.object({
    status: z.literal("failed"),
    reason: z.enum(["key-store", "memory", "damaged", "other"]),
    message: z.string(),
    isKeyMissing: z.literal(true).optional(),
  }),
]);
const encryptionAnswerSchema = z.object({
  error: z.string().nullable(),
  state: encryptionStateSchema,
});
/** A recovery code as a person types it: any length up to a limit, its reading is main's. */
const typedCodeSchema = z.string().max(200);

/** What the user has seen and closed, per installation. */
const seenSchema = z.object({ seen: z.array(z.string()).default([]) });

/**
 * Main's channels of a program (ELECTRON_APP section 6), beside the updater's and the license's:
 * a page's operation passed on to the data process, the program's identity, the backup
 * (ORTAK section 12), printing and WhatsApp opened with a ready text (ORTAK section 13).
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
      }),
    },
    "program:seen": { output: z.array(z.string()) },
    "program:mark-seen": {
      input: z.object({ key: z.string().min(1).max(120) }),
      output: z.array(z.string()),
    },
    // 8.1: whether a screen holds unsaved changes; main asks before a close drops them.
    "program:unsaved": {
      input: z.object({ isUnsaved: z.boolean() }),
      output: z.null(),
    },
    // 8.16: how large everything on the screen is, kept for this computer.
    "program:text-size": { output: z.enum(TEXT_SIZES) },
    "program:set-text-size": {
      input: z.object({ size: z.enum(TEXT_SIZES) }),
      output: z.enum(TEXT_SIZES),
    },
    "backup:list": { output: z.array(backupEntrySchema) },
    // 7.6: the backups that would restore, each read whole; for a data file that does not open.
    "backup:sound": { output: z.array(backupEntrySchema) },
    "backup:create": {
      output: z.union([
        backupEntrySchema,
        backupRefusalSchema.extend({ ok: z.literal(false) }),
      ]),
    },
    // 7.6: empty data in place of a damaged file, which is kept aside; sound data is not touched.
    "backup:start-over": {
      output: z.object({
        started: z.boolean(),
        refusal: backupRefusalSchema.optional(),
      }),
    },
    // 8.16: "Tüm verileri sil": what would go, then all of it after a backup.
    "backup:erase-summary": {
      output: z.object({ files: z.number() }),
    },
    "backup:erase-all": {
      input: z.object({ areMissingAccepted: z.boolean().optional() }),
      output: z.object({
        erased: z.boolean(),
        refusal: backupRefusalSchema.optional(),
        /** The files the backup could not take; nothing was deleted because of them. */
        missing: z.array(z.string()).optional(),
        /** An attachment another program held open could not be deleted. */
        areFilesLeft: z.boolean().optional(),
      }),
    },
    "backup:restore": {
      input: z.object({
        fileName: z.string().min(1).optional(),
        /** 7.5, an encrypted program: the code of the backup main asked it for. */
        recoveryCode: typedCodeSchema.optional(),
      }),
      output: z.object({
        restored: z.boolean(),
        refusal: backupRefusalSchema.optional(),
        // 7.6: the files the data refers to that the backup did not hold.
        missing: z.array(z.string()).optional(),
        // 7.5, an encrypted program only: what a restore cannot know.
        areDisposalsUnknown: z.boolean().optional(),
      }),
    },
    // 7.5: an encrypted program's key: its first start, another computer, a renewed code.
    "encryption:state": { output: encryptionStateSchema },
    "encryption:confirm-code": {
      input: z.object({ typed: typedCodeSchema }),
      output: encryptionAnswerSchema,
    },
    "encryption:unlock": {
      input: z.object({ recoveryCode: typedCodeSchema }),
      output: encryptionAnswerSchema,
    },
    "encryption:retry": { output: encryptionStateSchema },
    "encryption:renew-code": {
      output: z.object({ recoveryCode: z.string().nullable() }),
    },
    "encryption:cancel-renewal": { output: z.boolean() },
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
    // 7.1: WhatsApp opened with a ready text: in its application when one is installed
    // (`whatsapp://`), otherwise at wa.me in the browser; `opened` null with the reason when not.
    "external:whatsapp": {
      input: whatsAppSchema,
      output: z.object({
        opened: z.enum(["app", "web"]).nullable(),
        error: z.string().nullable(),
      }),
    },
    // 7.2: a record's outputs rendered by the data process (`outputs.render`, `outputs.merge`,
    // `outputs.excel`), a file an operation makes, the export and an import's spreadsheet.
    "outputs:render": {
      input: z.object({
        items: z.array(outputItemSchema).min(1).max(MAX_MERGED),
      }),
      output: z.object({
        document: z
          .object({
            html: z.string(),
            title: z.string(),
            fileName: z.string().optional(),
            widthMm: z.number(),
            heightMm: z.number().optional(),
          })
          .nullable(),
        error: z.string().nullable(),
      }),
    },
    "outputs:excel": {
      input: outputItemSchema.omit({ layout: true }),
      output: savedFileSchema,
    },
    "outputs:save-file": {
      input: z.object({
        channel: z.string().min(1).max(200),
        input: z.unknown(),
        title: z.string().min(1).max(120).optional(),
      }),
      output: savedFileSchema,
    },
    "transfer:export-excel": {
      input: z.object({ kinds: z.array(z.string().min(1)).min(1).optional() }),
      output: savedFileSchema,
    },
    "transfer:read-sheet": {
      input: z.object({ withTime: z.boolean().optional() }).optional(),
      output: savedFileSchema.extend({
        sheets: z.array(
          z.object({
            name: z.string(),
            rows: z.array(
              z.array(z.union([z.string(), z.number(), z.boolean(), z.null()]))
            ),
          })
        ),
      }),
    },
    // 8.13: a text file the user picks (a calendar's .ics), read whole for the page.
    "transfer:read-text": {
      input: z.object({
        extensions: z
          .array(z.string().regex(/^[a-z0-9]{1,10}$/iu))
          .min(1)
          .max(10),
        title: z.string().min(1).max(120).optional(),
      }),
      output: savedFileSchema.extend({ text: z.string().nullable() }),
    },
  },
  events: {
    // 8.14: another window of the program wrote; what is on screen is read again.
    "program:changed": z.null(),
    // 8.34: this window's own write has gone through; the shell's figures are read again.
    "program:wrote": z.null(),
  },
});

export {
  backupSettingsSchema,
  documentPdfSchema,
  documentPrintSchema,
  PROGRAM_CONTRACT,
  seenSchema,
  whatsAppSchema,
};

import { existsSync } from "node:fs";
import { mkdir, open, rename, rm } from "node:fs/promises";
import { join } from "node:path";

import { DataError } from "@handijitcom/data";
import type { DataRequester } from "@handijitcom/data/node";
import type { Handlers } from "@handijitcom/electron/main";

import type { ProgramBackup } from "./program-backup";
import type { PROGRAM_CONTRACT } from "./program-contract";
import type { ProgramGuard } from "./program-guard";
import { isFaultCode } from "./refusal-of";

type ProgramEraseOptions = {
  readonly data: DataRequester;
  readonly backup: () => Pick<ProgramBackup, "erase">;
  /** The company's folder, where an erasure under way is written down. */
  readonly folder: string;
  /** The company's attachments folder. */
  readonly attachments: string;
  readonly guard: ProgramGuard;
  /** Puts this computer's own settings back to a first start's. */
  readonly onWiped: () => Promise<void>;
  /** Sets the empty file up as a first start does. */
  readonly onErased: () => Promise<void>;
  readonly onError: (cause: unknown) => void;
};

/** "Tüm verileri sil" of a program (`createProgramErase`). */
type ProgramErase = {
  readonly handlers: Pick<
    Handlers<typeof PROGRAM_CONTRACT>,
    "backup:erase-all" | "backup:erase-summary"
  >;
  /**
   * The data as everything but the erasure reaches it (pages, jobs, the program's own channels): a
   * request that comes meanwhile waits, then is refused if the records are gone.
   */
  readonly hold: <T extends DataRequester>(data: T) => T;
  /** Ends an erasure the program or the computer went off in; before the records are opened. */
  readonly finish: () => Promise<void>;
};

/** The sentences of an erasure that did not happen, or did not end. */
const ERASE_REFUSALS = Object.freeze({
  damaged: "Kayıtlar okunamadığı için yedek alınamadı. Hiçbir şey silinmedi.",
  failed:
    "Yedek alınamadı, hiçbir şey silinmedi. Diskte yer olduğunu kontrol edip yeniden deneyin.",
  unfinished:
    "Silme tamamlanamadı. Programı kapatıp yeniden açın; açılırken tamamlanır.",
  gone: "Kayıtlar silindi, bu işlem yapılmadı.",
});

/** Written once the backup is there: from then on the erasure is finished, whatever happens. */
const MARK = "erasing";

// A file open in another program holds on for a moment on Windows.
const REMOVAL = {
  recursive: true,
  force: true,
  maxRetries: 5,
  retryDelay: 200,
} as const;

/**
 * "Tüm verileri sil" (8.16, ORTAK section 7): every record, attachment and setting of the program,
 * after a `before-reset` backup; without that backup nothing is deleted. The license, the backups and
 * an encrypted file's recovery code stay. A program that goes off meanwhile opens with its records as
 * they were, or empty: a mark on the disk, written between the backup and the first deletion, tells the
 * next start to finish.
 */
const createProgramErase = ({
  data,
  backup,
  folder,
  attachments,
  guard,
  onWiped,
  onErased,
  onError,
}: ProgramEraseOptions): ProgramErase => {
  const mark = join(folder, MARK);
  /** Resolves whether the records are gone; null while none is under way. */
  let running: Promise<boolean> | null = null;

  const begin = async (): Promise<void> => {
    const file = await open(`${mark}.part`, "w");
    try {
      // On the disk before anything is deleted, a power cut included.
      await file.sync();
    } finally {
      await file.close();
    }
    await rename(`${mark}.part`, mark);
  };

  /** Everything the mark stands for; answers whether some attachments could not be deleted. */
  const wipe = async (): Promise<boolean> => {
    await data.request({ type: "reset" });
    const areFilesLeft = await rm(attachments, REMOVAL).then(
      () => false,
      (error: unknown) => {
        onError(error);
        return true;
      }
    );
    await mkdir(attachments, { recursive: true });
    await onWiped();
    await rm(mark, REMOVAL);
    return areFilesLeft;
  };

  type Answer = Awaited<
    ReturnType<ProgramErase["handlers"]["backup:erase-all"]>
  >;
  const erase = async (areMissingAccepted: boolean): Promise<Answer> => {
    let isBegun = false;
    let areFilesLeft = false;
    try {
      const missing = await backup().erase(areMissingAccepted, async () => {
        await begin();
        isBegun = true;
        areFilesLeft = await wipe();
      });
      if (!isBegun) return { erased: false, missing: [...missing] };
    } catch (error) {
      onError(error);
      if (isBegun)
        return {
          erased: false,
          refusal: {
            code: "ERASE_UNFINISHED",
            message: ERASE_REFUSALS.unfinished,
          },
        };
      const isSaid = error instanceof DataError && !isFaultCode(error.code);
      return {
        erased: false,
        refusal: {
          code: isSaid ? error.code : "BACKUP_FAILED",
          message: isSaid ? error.message : ERASE_REFUSALS.failed,
        },
      };
    }
    await onErased();
    return { erased: true, ...(areFilesLeft ? { areFilesLeft } : {}) };
  };

  return {
    handlers: {
      "backup:erase-summary": async () => {
        const files = await data.request<readonly string[]>({
          type: "attachments",
        });
        return { files: files.length };
      },
      "backup:erase-all": async ({ areMissingAccepted = false }) => {
        const refused = guard.check("backup:erase-all");
        if (refused !== null)
          return {
            erased: false,
            refusal: { code: refused.code, message: refused.message },
          };
        if (running !== null) await running;
        const { health } = await data.request<{ health: string }>({
          type: "manifest",
        });
        if (health !== "ok")
          return {
            erased: false,
            refusal: { code: "DATA_CORRUPT", message: ERASE_REFUSALS.damaged },
          };
        const work = erase(areMissingAccepted);
        running = work.then(
          ({ erased, refusal }) =>
            erased || refusal?.code === "ERASE_UNFINISHED"
        );
        const answer = await work;
        // Unfinished, the next start goes on: a record written until then would be deleted with it.
        if (answer.refusal?.code !== "ERASE_UNFINISHED") running = null;
        return answer;
      },
    },
    hold: (held) => ({
      ...held,
      request: async (request: Parameters<typeof held.request>[0]) => {
        if (running !== null && (await running))
          throw new DataError(ERASE_REFUSALS.gone, "DATA_ERASED");
        return held.request(request);
      },
    }),
    finish: async () => {
      if (existsSync(mark)) await wipe();
    },
  };
};

export type { ProgramErase, ProgramEraseOptions };
export { createProgramErase, ERASE_REFUSALS };

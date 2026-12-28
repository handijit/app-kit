import type { IpcMainInvokeEvent } from "electron";

import { isProgramRefusal } from "@handijitcom/app-kit";

type AnyHandler = (input: unknown, event: IpcMainInvokeEvent) => unknown;

/** Handlers that put other data in place without being among the channels that write. */
const REPLACING = ["backup:restore", "backup:start-over"];

/** Several writes in a row (an import) are told once. */
const TELL_AFTER_MS = 100;

type ProgramChangesOptions = {
  readonly writes: Iterable<string>;
  /** Tells every window; the one whose page wrote reads its own writes itself. */
  readonly tell: (writer: number) => void;
};

type ProgramChanges = {
  /** The same handlers, a write among them told of once it has gone through. */
  readonly watch: <H extends object>(handlers: H) => H;
};

/**
 * Two windows on the same records (8.14): once a page's write has gone through, the other windows
 * are told to read again, and the writer that it has (8.34).
 */
const createProgramChanges = ({
  writes,
  tell,
}: ProgramChangesOptions): ProgramChanges => {
  const writing = new Set(writes);
  const timers = new Map<number, NodeJS.Timeout>();
  const wrote = (writer: number): void => {
    if (timers.has(writer)) return;
    timers.set(
      writer,
      setTimeout(() => {
        timers.delete(writer);
        tell(writer);
      }, TELL_AFTER_MS)
    );
  };
  const isWrite = (name: string, input: unknown): boolean =>
    writing.has(
      name === "program:invoke" ? (input as { channel: string }).channel : name
    ) || REPLACING.includes(name);

  return {
    watch: <H extends object>(handlers: H): H =>
      Object.fromEntries(
        Object.entries(handlers as Record<string, AnyHandler>).map(
          ([name, handler]) => [
            name,
            async (input: unknown, event: IpcMainInvokeEvent) => {
              const answer = await handler(input, event);
              if (isWrite(name, input) && !isProgramRefusal(answer))
                wrote(event.sender.id);
              return answer;
            },
          ]
        )
      ) as H,
  };
};

export { createProgramChanges, TELL_AFTER_MS };

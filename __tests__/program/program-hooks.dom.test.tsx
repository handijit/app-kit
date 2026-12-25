import {
  act,
  render,
  renderHook,
  screen,
  waitFor,
} from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, test, vi } from "vitest";

import { createProgramClient, ProgramRefusalError } from "../../lib/index";
import {
  LOAD_FAILED,
  useLoad,
  useProgramClient,
  useSeen,
} from "../../lib/program-react";
import { ProgramStateProvider } from "../../lib/program-react/program-context";

const clientWith = (
  answers: Record<string, unknown>,
  fail: ReadonlySet<string> = new Set()
) =>
  createProgramClient({
    invoke: vi.fn(async (channel: string, input?: unknown) => {
      if (fail.has(channel)) throw new Error(channel);
      const answer = answers[channel];
      return typeof answer === "function"
        ? (answer as (input: unknown) => unknown)(input)
        : answer;
    }),
  });

const wrapper =
  (client: ReturnType<typeof createProgramClient>) =>
  ({ children }: { children: ReactNode }) => (
    <ProgramStateProvider client={client}>{children}</ProgramStateProvider>
  );

describe("the program hooks", () => {
  test("useSeen should count nothing seen when main cannot answer", async () => {
    const client = clientWith({}, new Set(["program:seen"]));
    const { result } = renderHook(() => useSeen("tip"), {
      wrapper: wrapper(client),
    });
    await waitFor(() => expect(result.current.isSeen).toBe(false));
  });

  test("useSeen should close at the press, before main has written it", async () => {
    const answers: ((kept: string[]) => void)[] = [];
    const client = clientWith({
      "program:seen": ["old"],
      "program:mark-seen": () =>
        new Promise<string[]>((answer) => answers.push(answer)),
    });
    const { result } = renderHook(
      () => ({
        tip: useSeen("tip"),
        list: useSeen("list"),
        old: useSeen("old"),
      }),
      { wrapper: wrapper(client) }
    );
    await waitFor(() => expect(result.current.old.isSeen).toBe(true));
    act(() => {
      void result.current.tip.markSeen();
      void result.current.list.markSeen();
    });
    expect(result.current.tip.isSeen).toBe(true);
    expect(result.current.list.isSeen).toBe(true);
    // The first answer knows nothing of the second mark, and takes it back from nobody.
    await waitFor(() => expect(answers).toHaveLength(2));
    await act(async () => answers[0]?.(["old", "tip"]));
    expect(result.current.list.isSeen).toBe(true);
  });

  test("useSeen should bring no other mark back when pressed while the marks load", async () => {
    let load: (kept: string[]) => void = () => undefined;
    const client = clientWith({
      "program:seen": () => new Promise<string[]>((done) => (load = done)),
      "program:mark-seen": ({ key }: { key: string }) => ["old", key],
    });
    const { result } = renderHook(
      () => ({ tip: useSeen("tip"), old: useSeen("old") }),
      { wrapper: wrapper(client) }
    );
    let marked: Promise<void> = Promise.resolve();
    act(() => void (marked = result.current.tip.markSeen()));
    expect(result.current.old.isSeen).toBeNull();
    await act(() => marked);
    expect(result.current.old.isSeen).toBe(true);
    // The list asked before the press arrives last.
    await act(async () => load(["old"]));
    expect(result.current.tip.isSeen).toBe(true);
  });

  test("useSeen should say nothing while loading, then mark", async () => {
    const client = clientWith({
      "program:seen": [],
      "program:mark-seen": ({ key }: { key: string }) => [key],
    });
    const { result } = renderHook(
      () => ({ seen: useSeen("whats-new.1.2"), client: useProgramClient() }),
      {
        wrapper: wrapper(client),
      }
    );
    expect(result.current.seen.isSeen).toBeNull();
    await waitFor(() => expect(result.current.seen.isSeen).toBe(false));
    await act(() => result.current.seen.markSeen());
    expect(result.current.seen.isSeen).toBe(true);
    expect(result.current.client).toBe(client);
  });

  test("a hook should say it needs ProgramFrame", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(() => renderHook(() => useSeen("x"))).toThrow(/ProgramFrame/);
  });

  test("useLoad should load, reload, keep a refusal's sentence and hide a fault's text", async () => {
    let round = 0;
    const load = vi.fn(async () => {
      round += 1;
      if (round === 2)
        throw new ProgramRefusalError({
          ok: false,
          code: "X",
          message: "Kayıt yok.",
        });
      if (round === 3) throw new Error("IpcError: HANDLER_FAILED");
      return `veri ${round}`;
    });
    const Probe = () => {
      const state = useLoad(load, ["a"]);
      return (
        <button type="button" onClick={state.reload}>
          {state.isLoading ? "yükleniyor" : (state.error ?? state.data)}
        </button>
      );
    };
    render(<Probe />);
    expect(await screen.findByText("veri 1")).toBeTruthy();
    act(() => screen.getByRole("button").click());
    expect(await screen.findByText("Kayıt yok.")).toBeTruthy();
    act(() => screen.getByRole("button").click());
    expect(await screen.findByText(LOAD_FAILED)).toBeTruthy();
  });

  test("useLoad should drop an answer that came after its keys changed", async () => {
    let resolveFirst: (value: string) => void = () => undefined;
    const loads = [
      () => new Promise<string>((done) => (resolveFirst = done)),
      () => Promise.reject(new Error("late")),
      async () => "second",
    ];
    const { result, rerender } = renderHook(
      ({ key }) => useLoad(loads[key] as () => Promise<string>, [key]),
      {
        initialProps: { key: 0 },
      }
    );
    rerender({ key: 1 });
    rerender({ key: 2 });
    resolveFirst("first");
    await waitFor(() => expect(result.current.data).toBe("second"));
  });
});

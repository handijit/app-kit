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
  useFeatures,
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
  (
    client: ReturnType<typeof createProgramClient>,
    defaults: readonly string[] = []
  ) =>
  ({ children }: { children: ReactNode }) => (
    <ProgramStateProvider client={client} defaultFeatures={defaults}>
      {children}
    </ProgramStateProvider>
  );

describe("the program hooks", () => {
  test("useFeatures should start from the defaults, then follow the switches", async () => {
    let stored: string[] | null = null;
    const client = clientWith({
      "program:features": () => stored,
      "program:set-feature": ({ id, isOn }: { id: string; isOn: boolean }) =>
        (stored = isOn
          ? [...(stored ?? []), id]
          : (stored ?? []).filter((x) => x !== id)),
      "program:seen": [],
    });
    const { result } = renderHook(() => useFeatures(), {
      wrapper: wrapper(client, ["payments"]),
    });
    expect(result.current.isLoading).toBe(true);
    await waitFor(() => expect(result.current.enabled).toEqual(["payments"]));
    expect(result.current.isOn("payments")).toBe(true);
    await act(() => result.current.set("address", true));
    expect(result.current.enabled).toEqual(["address"]);
  });

  test("useFeatures should fall back to the defaults when main cannot answer", async () => {
    const client = clientWith(
      {},
      new Set(["program:features", "program:seen"])
    );
    const { result } = renderHook(() => useSeen("tip"), {
      wrapper: wrapper(client, ["x"]),
    });
    await waitFor(() => expect(result.current.isSeen).toBe(false));
    const features = renderHook(() => useFeatures(), {
      wrapper: wrapper(client, ["x"]),
    });
    await waitFor(() => expect(features.result.current.enabled).toEqual(["x"]));
  });

  test("useSeen should say nothing while loading, then mark", async () => {
    const client = clientWith({
      "program:features": null,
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

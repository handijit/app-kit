import { act, renderHook } from "@testing-library/react";
import { describe, expect, test } from "vitest";

import { useCommandPalette } from "../../lib/react";

describe("useCommandPalette", () => {
  test("should start shut with the first key", () => {
    const { result } = renderHook(() => useCommandPalette());
    expect(result.current.isOpen).toBe(false);
    expect(result.current.paletteKey).toBe(0);
    expect(result.current.paletteProps.isOpen).toBe(false);
  });

  test("should open and close, with a new key after every close", () => {
    const { result } = renderHook(() => useCommandPalette());
    act(() => {
      result.current.open();
    });
    expect(result.current.isOpen).toBe(true);
    expect(result.current.paletteProps.isOpen).toBe(true);
    act(() => {
      result.current.close();
    });
    expect(result.current.isOpen).toBe(false);
    expect(result.current.paletteKey).toBe(1);
    act(() => {
      result.current.paletteProps.onOpen();
    });
    expect(result.current.isOpen).toBe(true);
    act(() => {
      result.current.paletteProps.onClose();
    });
    expect(result.current.isOpen).toBe(false);
    expect(result.current.paletteKey).toBe(2);
  });

  test("should not open while blocked", () => {
    const { result } = renderHook(() => useCommandPalette({ isBlocked: true }));
    act(() => {
      result.current.open();
    });
    expect(result.current.isOpen).toBe(false);
    expect(result.current.paletteProps.isOpen).toBe(false);
  });

  test("should not stay open once blocked", () => {
    const { result, rerender } = renderHook(
      ({ isBlocked }: { isBlocked: boolean }) =>
        useCommandPalette({ isBlocked }),
      { initialProps: { isBlocked: false } }
    );
    act(() => {
      result.current.open();
    });
    expect(result.current.isOpen).toBe(true);
    rerender({ isBlocked: true });
    expect(result.current.isOpen).toBe(false);
    expect(result.current.paletteProps.isOpen).toBe(false);
  });
});

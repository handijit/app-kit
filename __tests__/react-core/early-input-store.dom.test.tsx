import { render, renderHook } from "@testing-library/react";
import { Suspense } from "react";
import { afterEach, describe, expect, test } from "vitest";

import {
  armEarlyInput,
  holdWhileLoading,
  installEarlyInput,
  releaseEarlyInput,
  ScreenLoading,
  uninstallEarlyInput,
  useEarlyInput,
  useReleaseEarlyInput,
} from "../../lib/react";
import { violationsInBothThemes } from "../support/dom";
import { Main } from "./support";

const noDefer = (step: () => void): void => {
  step();
};

afterEach(() => {
  uninstallEarlyInput();
});

describe("installEarlyInput", () => {
  test("should install one holder and return it on every call", () => {
    const holder = installEarlyInput({ defer: noDefer });
    expect(installEarlyInput()).toBe(holder);
    expect(holder.isActive).toBe(false);
  });
});

describe("uninstallEarlyInput", () => {
  test("should dispose the holder and let the next install make a new one", () => {
    const first = installEarlyInput({ defer: noDefer });
    armEarlyInput();
    uninstallEarlyInput();
    const second = installEarlyInput({ defer: noDefer });
    expect(second).not.toBe(first);
    expect(second.isActive).toBe(false);
  });

  test("should do nothing without a holder", () => {
    uninstallEarlyInput();
    expect(() => {
      uninstallEarlyInput();
    }).not.toThrow();
  });
});

describe("armEarlyInput and releaseEarlyInput", () => {
  test("should arm and release the installed holder", () => {
    const holder = installEarlyInput({ defer: noDefer });
    armEarlyInput();
    expect(holder.isActive).toBe(true);
    releaseEarlyInput();
    expect(holder.isActive).toBe(false);
  });

  test("should do nothing without a holder", () => {
    expect(() => {
      armEarlyInput();
      releaseEarlyInput();
    }).not.toThrow();
  });
});

describe("holdWhileLoading", () => {
  test("should hold through the installed holder until its end", () => {
    const holder = installEarlyInput({ defer: noDefer });
    const end = holdWhileLoading();
    expect(holder.isActive).toBe(true);
    end();
    expect(holder.isActive).toBe(false);
  });

  test("should return an end that does nothing without a holder", () => {
    const end = holdWhileLoading();
    expect(end()).toBeUndefined();
  });
});

describe("useEarlyInput", () => {
  test("should arm for a screen that takes typing and release for another", () => {
    const holder = installEarlyInput({ defer: noDefer });
    const { rerender } = renderHook(
      ({ identity, takesInput }: { identity: string; takesInput: boolean }) =>
        useEarlyInput(identity, takesInput),
      { initialProps: { identity: "product:new", takesInput: true } }
    );
    expect(holder.isActive).toBe(true);
    rerender({ identity: "products", takesInput: false });
    expect(holder.isActive).toBe(false);
    rerender({ identity: "order:new", takesInput: true });
    expect(holder.isActive).toBe(true);
  });
});

describe("useReleaseEarlyInput", () => {
  test("should release only for a screen without a field", () => {
    const holder = installEarlyInput({ defer: noDefer });
    armEarlyInput();
    const { rerender } = renderHook(
      ({ hasNoField }: { hasNoField: boolean }) =>
        useReleaseEarlyInput(hasNoField),
      { initialProps: { hasNoField: false } }
    );
    expect(holder.isActive).toBe(true);
    rerender({ hasNoField: true });
    expect(holder.isActive).toBe(false);
  });
});

describe("ScreenLoading", () => {
  test("should hold the keys while shown and draw nothing", async () => {
    const holder = installEarlyInput({ defer: noDefer });
    const { container, unmount } = render(<ScreenLoading />, {
      wrapper: Main,
    });
    expect(container.querySelector("main")?.childNodes.length).toBe(0);
    expect(holder.isActive).toBe(true);
    expect(await violationsInBothThemes()).toEqual([]);
    unmount();
    expect(holder.isActive).toBe(false);
  });

  test("should serve as a lazy screen's fallback", () => {
    const holder = installEarlyInput({ defer: noDefer });
    const never = new Promise<never>(() => undefined);
    const Pending = (): never => {
      throw never;
    };
    render(
      <Suspense fallback={<ScreenLoading />}>
        <Pending />
      </Suspense>
    );
    expect(holder.isActive).toBe(true);
  });
});

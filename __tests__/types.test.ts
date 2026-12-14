import type { Kurus } from "@handijitcom/decimal";
import { describe, expect, expectTypeOf, test } from "vitest";

import { applyMove, createFormat, mergeTexts } from "../lib/index";
import type {
  NavigationMove,
  ReadOnlyNotice,
  TextOverrides,
} from "../lib/index";
import type { JobSchedule } from "../lib/main";
import type {
  AppShellProps,
  KanbanCard,
  ReadOnlyBannerProps,
} from "../lib/react";
import type { AnyRecordDefinition, RecordScreenProps } from "../lib/records";
import { PRODUCT } from "./records/support/products";

type Route = { view: "list" } | { view: "item"; id: string };

describe("type surface", () => {
  test("should keep the program's route type through a move", () => {
    const stack: readonly Route[] = [{ view: "list" }];
    const next = applyMove<Route>(stack, {
      kind: "navigate",
      route: { view: "item", id: "1" },
    });
    expectTypeOf(next).toEqualTypeOf<readonly Route[]>();
    expectTypeOf<NavigationMove<Route>>().toMatchTypeOf<{ kind: string }>();
    // @ts-expect-error a route of another program is refused
    applyMove<Route>(stack, { kind: "navigate", route: { view: "other" } });
    expect(next.length).toBe(2);
  });

  test("should take the data contract's scaled integers, not text", () => {
    const { formatMoney } = createFormat();
    expectTypeOf(formatMoney)
      .parameter(0)
      .toEqualTypeOf<Kurus | null | undefined>();
    // @ts-expect-error an amount is a Kurus, never typed text
    expect(() => formatMoney("12,50")).toThrow(TypeError);
  });

  test("should lay over a package's texts only what it names", () => {
    const texts = { title: "Başlık", rows: (count: number) => String(count) };
    const merged = mergeTexts(texts, { title: "Ad" });
    expectTypeOf(merged).toEqualTypeOf<typeof texts>();
    expectTypeOf<TextOverrides<typeof texts>>().toEqualTypeOf<{
      readonly title?: string;
      readonly rows?: (count: number) => string;
    }>();
    // @ts-expect-error a word of another type is refused
    mergeTexts(texts, { title: 1 });
    expect(merged.title).toBe("Ad");
  });

  test("should say the read-only line and tooltip only; the license decides the rest", () => {
    expectTypeOf<ReadOnlyNotice>().toEqualTypeOf<{
      message: string;
      tooltip: string;
    }>();
    expectTypeOf<ReadOnlyBannerProps["notice"]>().toEqualTypeOf<
      ReadOnlyNotice | null | undefined
    >();
  });

  test("should size the sidebar by ui's shell, not by a width of its own", () => {
    expectTypeOf<AppShellProps<Route>>().not.toHaveProperty("sidebarWidth");
    expectTypeOf<AppShellProps<Route>["onOpenAddons"]>().toEqualTypeOf<
      (() => void) | undefined
    >();
  });

  test("should colour a card in ui 4's status roles", () => {
    expectTypeOf<KanbanCard["tone"]>().toEqualTypeOf<
      "info" | "success" | "warning" | "danger" | undefined
    >();
    const card: KanbanCard = {
      id: "1",
      columnId: "a",
      title: "A",
      // @ts-expect-error ui 4 has no ink tone (2.0: it is warning)
      tone: "ink",
    };
    expect(card.id).toBe("1");
  });

  test("should take engine-kit's record definition as it is", () => {
    expectTypeOf(PRODUCT).toMatchTypeOf<AnyRecordDefinition>();
    expectTypeOf<
      RecordScreenProps["definition"]
    >().toEqualTypeOf<AnyRecordDefinition>();
  });

  test("should schedule in the three kinds only", () => {
    expectTypeOf<JobSchedule["kind"]>().toEqualTypeOf<
      "every" | "daily" | "day-change"
    >();
  });
});

import { describe, expect, test, vi } from "vitest";

import { createDataBus } from "@handijitcom/app-kit";

describe("createDataBus", () => {
  test("should read a channel's area before its first colon", () => {
    const bus = createDataBus();
    expect(bus.areaOf("products:list")).toBe("products");
    expect(bus.areaOf("products:list:page")).toBe("products");
    expect(bus.areaOf("stock")).toBe("stock");
    expect(bus.areaOf("")).toBe("");
  });

  test("should watch a channel's own area and those it depends on", () => {
    const bus = createDataBus({ depends: { stock: ["products", "units"] } });
    expect(bus.watchedAreas("stock:levels")).toEqual(
      new Set(["stock", "products", "units"])
    );
    expect(bus.watchedAreas("products:list")).toEqual(new Set(["products"]));
  });

  test("should not read a dependency from the object's prototype", () => {
    const bus = createDataBus();
    expect(bus.watchedAreas("toString:x")).toEqual(new Set(["toString"]));
    expect(bus.watchedAreas("__proto__")).toEqual(new Set(["__proto__"]));
  });

  test("should tell the subscriptions of an invalidated area", () => {
    const bus = createDataBus({ depends: { stock: ["products"] } });
    const products = vi.fn();
    const stock = vi.fn();
    const customers = vi.fn();
    bus.subscribe("products:list", products);
    bus.subscribe("stock:levels", stock);
    bus.subscribe("customers:list", customers);
    bus.invalidate("products");
    expect(products).toHaveBeenCalledTimes(1);
    expect(stock).toHaveBeenCalledTimes(1);
    expect(customers).toHaveBeenCalledTimes(0);
    bus.invalidate("stock", "customers");
    expect(products).toHaveBeenCalledTimes(1);
    expect(stock).toHaveBeenCalledTimes(2);
    expect(customers).toHaveBeenCalledTimes(1);
    bus.invalidate();
    expect(stock).toHaveBeenCalledTimes(2);
  });

  test("should tell everyone on reloadAll", () => {
    const bus = createDataBus();
    const a = vi.fn();
    const b = vi.fn();
    bus.subscribe("a", a);
    bus.subscribe("b:x", b);
    bus.reloadAll();
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(1);
  });

  test("should count the same function subscribed twice as two subscriptions", () => {
    const bus = createDataBus();
    const listener = vi.fn();
    const first = bus.subscribe("a", listener);
    bus.subscribe("a", listener);
    bus.invalidate("a");
    expect(listener).toHaveBeenCalledTimes(2);
    first();
    bus.invalidate("a");
    expect(listener).toHaveBeenCalledTimes(3);
  });

  test("should stop telling after unsubscribe, also when called twice", () => {
    const bus = createDataBus();
    const listener = vi.fn();
    const unsubscribe = bus.subscribe("a", listener);
    unsubscribe();
    unsubscribe();
    bus.reloadAll();
    expect(listener).toHaveBeenCalledTimes(0);
  });

  test("should not tell a listener another one unsubscribed during the notification", () => {
    const bus = createDataBus();
    const second = vi.fn();
    let unsubscribeSecond = (): void => undefined;
    const first = vi.fn(() => {
      unsubscribeSecond();
    });
    bus.subscribe("a", first);
    unsubscribeSecond = bus.subscribe("a", second);
    bus.invalidate("a");
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(0);
  });

  test("should let a listener unsubscribe itself while being told", () => {
    const bus = createDataBus();
    const other = vi.fn();
    let unsubscribe = (): void => undefined;
    const self = vi.fn(() => {
      unsubscribe();
    });
    unsubscribe = bus.subscribe("a", self);
    bus.subscribe("a", other);
    bus.invalidate("a");
    bus.invalidate("a");
    expect(self).toHaveBeenCalledTimes(1);
    expect(other).toHaveBeenCalledTimes(2);
  });

  test("should not tell a listener subscribed during the notification", () => {
    const bus = createDataBus();
    const late = vi.fn();
    bus.subscribe("a", () => {
      bus.subscribe("a", late);
    });
    bus.invalidate("a");
    expect(late).toHaveBeenCalledTimes(0);
    bus.invalidate("a");
    expect(late).toHaveBeenCalledTimes(1);
  });

  test("should take another way to read a channel's area", () => {
    const bus = createDataBus({
      areaOf: (channel) => channel.split("/")[0] ?? channel,
    });
    const listener = vi.fn();
    bus.subscribe("orders/open", listener);
    expect(bus.areaOf("orders/open")).toBe("orders");
    bus.invalidate("orders");
    expect(listener).toHaveBeenCalledTimes(1);
  });
});

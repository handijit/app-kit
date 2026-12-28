import type { Kurus, Pct2, Price4, Qty4, Rate6 } from "@handijitcom/decimal";
import { describe, expect, expectTypeOf, test } from "vitest";

import {
  parseDecimal,
  parseKurus,
  parsePct,
  parsePrice,
  parseQuantity,
  parseRate,
} from "@handijitcom/app-kit";

describe("parseQuantity", () => {
  test("should read Turkish and programmer's decimals as a Qty4", () => {
    expect(parseQuantity("12,5")).toBe(125_000);
    expect(parseQuantity("12.5")).toBe(125_000);
    expect(parseQuantity(" 3 ")).toBe(30_000);
    expect(parseQuantity("-2,25")).toBe(-22_500);
    expect(parseQuantity("1 234,5")).toBe(12_345_000);
    expect(parseQuantity("+5")).toBe(50_000);
    expect(parseQuantity(",5")).toBe(5000);
    expect(parseQuantity("5,")).toBe(50_000);
  });

  test("should read a dot followed by groups of three as a thousands separator", () => {
    expect(parseQuantity("1.250")).toBe(12_500_000);
    expect(parseQuantity("1.234.567")).toBe(12_345_670_000);
    expect(parseQuantity("-1.234")).toBe(-12_340_000);
    expect(parseQuantity("1.234.567,8")).toBe(12_345_678_000);
    // Not groups of three: a decimal point.
    expect(parseQuantity("1.25")).toBe(12_500);
    // A first group starting with zero: a decimal point.
    expect(parseQuantity("0.250")).toBe(2500);
  });

  test("should be null for anything that is not a number", () => {
    for (const input of [
      "",
      "  ",
      "abc",
      "1,2,3",
      "1.2.3",
      "1e3",
      "--1",
      ",",
      "12,5,1",
      "12.34,5",
      "0.234,5",
      "1,2.5",
      "NaN",
      "Infinity",
    ]) {
      expect(parseQuantity(input), input).toBe(null);
    }
  });

  test("should round halves away from zero from the digits, not through a float", () => {
    // Number("0.00145") * 10000 is 14.499999999999998.
    expect(parseQuantity("0,00145")).toBe(15);
    expect(parseQuantity("0,00144")).toBe(14);
    expect(parseQuantity("-0,00145")).toBe(-15);
    expect(parseQuantity("1,00005")).toBe(10_001);
  });

  test("should never answer negative zero", () => {
    expect(Object.is(parseQuantity("-0,00004"), 0)).toBe(true);
    expect(Object.is(parseQuantity("-0"), 0)).toBe(true);
    expect(Object.is(parseDecimal("-0,4", 0), 0)).toBe(true);
  });

  test("should be null beyond the safe integers", () => {
    expect(parseQuantity("900719925474099")).toBe(null);
    expect(parseDecimal(String(Number.MAX_SAFE_INTEGER), 0)).toBe(
      Number.MAX_SAFE_INTEGER
    );
    expect(parseDecimal("9007199254740992", 0)).toBe(null);
  });
});

describe("parseKurus", () => {
  test("should read a lira amount through @handijitcom/tr first", () => {
    expect(parseKurus("1.234,56")).toBe(123_456);
    expect(parseKurus("12")).toBe(1200);
    expect(parseKurus("0,5")).toBe(50);
    expect(parseKurus("-0,05")).toBe(-5);
  });

  test("should fall back to the decimal reading for what tr does not read", () => {
    expect(parseKurus("1234.56")).toBe(123_456);
    expect(parseKurus("x")).toBe(null);
    expect(parseKurus("")).toBe(null);
  });

  test("should read other currencies at their minor digits", () => {
    expect(parseKurus("3.750", "JPY")).toBe(3750);
    expect(parseKurus("12,345", "HAS-G")).toBe(12_345);
    expect(parseKurus("50", "USD")).toBe(5000);
  });

  test("should read a comma before three digits as thousands", () => {
    expect(parseKurus("1,500")).toBe(150_000);
    expect(parseKurus("-1,500 TL")).toBe(-150_000);
    expect(parseKurus("12,345,678")).toBe(1_234_567_800);
    expect(parseKurus("1,5000")).toBe(150);
    expect(parseKurus("1234,500")).toBe(123_450);
    expect(parseKurus("1,500.50")).toBe(null);
  });

  test("should round once, at the minor unit", () => {
    expect(parseKurus("0,0049")).toBe(0);
    expect(parseKurus("0,005")).toBe(1);
    expect(parseKurus("0,675")).toBe(68);
  });

  test("should throw a RangeError for a currency the code table does not know", () => {
    expect(() => parseKurus("1", "XYZ")).toThrow(RangeError);
  });
});

describe("parsePrice, parseRate and parsePct", () => {
  test("should read prices, rates and percentages", () => {
    expect(parsePrice("12,3456")).toBe(123_456);
    expect(parsePrice("0,045")).toBe(450);
    expect(parsePrice("0,125")).toBe(1250);
    expect(parsePrice("1,500")).toBe(15_000_000);
    expect(parsePrice("x")).toBe(null);
    expect(parseRate("34,123456")).toBe(34_123_456);
    expect(parseRate("34,1234567")).toBe(34_123_457);
    expect(parseRate("")).toBe(null);
    expect(parsePct("%20")).toBe(2000);
    expect(parsePct("20")).toBe(2000);
    expect(parsePct("20%")).toBe(2000);
    expect(parsePct(" %12,5 ")).toBe(1250);
    expect(parsePct("%")).toBe(null);
    expect(parsePct("%%20")).toBe(null);
  });

  test("should answer each its contract type", () => {
    expectTypeOf(parseQuantity).returns.toEqualTypeOf<Qty4 | null>();
    expectTypeOf(parseKurus).returns.toEqualTypeOf<Kurus | null>();
    expectTypeOf(parsePrice).returns.toEqualTypeOf<Price4 | null>();
    expectTypeOf(parseRate).returns.toEqualTypeOf<Rate6 | null>();
    expectTypeOf(parsePct).returns.toEqualTypeOf<Pct2 | null>();
  });
});

describe("parseDecimal", () => {
  test("should read at any scale", () => {
    expect(parseDecimal("12,3456", 4)).toBe(123_456);
    expect(parseDecimal("12,5", 4)).toBe(125_000);
    expect(parseDecimal("1.250", 4)).toBe(12_500_000);
    expect(parseDecimal("7,9", 0)).toBe(8);
    expect(parseDecimal("7,4", 0)).toBe(7);
  });

  test("should throw a RangeError for a scale outside 0–20", () => {
    expect(() => parseDecimal("1", 21)).toThrow(RangeError);
    expect(() => parseDecimal("x", -1)).toThrow(RangeError);
  });
});

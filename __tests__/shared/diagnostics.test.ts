import { describe, expect, test } from "vitest";

import { createDiagnostics, redact } from "@handijitcom/app-kit";

describe("redact", () => {
  test("should black out what follows a secret's name", () => {
    expect(redact("password=hunter2&x=1")).toBe("password=[gizli]&x=1");
    expect(redact('token: "abc123"')).toBe('token: "[gizli]"');
    expect(redact('{"api_key":"k1"}')).toBe('{"api_key":"[gizli]"}');
    expect(redact("apikey = zzz")).toBe("apikey = [gizli]");
    expect(redact("API-KEY:zzz")).toBe("API-KEY:[gizli]");
    expect(redact("parola gizlisey")).toBe("parola [gizli]");
    expect(redact("Cookie: sid=1; x=2")).toBe("Cookie: [gizli]; x=2");
    expect(redact("Bearer abcdef")).toBe("Bearer [gizli]");
  });

  test("should black out e-mail addresses", () => {
    expect(redact("mail ayse.yilmaz+x@example.com.tr now")).toBe(
      "mail [e-posta] now"
    );
  });

  test("should black out IBANs, with or without spaces", () => {
    expect(redact("IBAN TR33 0006 1005 1978 6457 8413 26 ok")).toBe(
      "IBAN [iban] ok"
    );
    expect(redact("tr330006100519786457841326")).toBe("[iban]");
  });

  test("should black out a long run of letters and digits", () => {
    expect(redact("id 0123456789abcdef0123456789abcdef")).toBe("id [anahtar]");
    expect(redact("id abcdefghijabcdefghijabcdefghija")).toBe(
      "id abcdefghijabcdefghijabcdefghija"
    );
  });

  test("should black out mobile and landline numbers", () => {
    expect(redact("+90 532 123 45 67")).toBe("[telefon]");
    expect(redact("0532 123 4567")).toBe("[telefon]");
    expect(redact("05321234567")).toBe("[telefon]");
    expect(redact("+905321234567")).toBe("[telefon]");
    expect(redact("0 (212) 555 12 34")).toBe("[telefon]");
    expect(redact("+90 312 555-12-34")).toBe("[telefon]");
  });

  test("should black out identity and tax numbers standing alone", () => {
    expect(redact("tckn 12345678901 vkn 1234567890")).toBe(
      "tckn [kimlik no] vkn [kimlik no]"
    );
  });

  test("should leave amounts and dates alone", () => {
    expect(redact("price 1234567890.50 and 1,1234567890")).toBe(
      "price 1234567890.50 and 1,1234567890"
    );
    expect(redact("123456789012")).toBe("123456789012");
    expect(redact("plain text 2026-11-12 12:00")).toBe(
      "plain text 2026-11-12 12:00"
    );
    expect(redact("")).toBe("");
  });

  test("should hide the user's name in a home folder", () => {
    expect(
      redact(
        "/Users/ayse/Library/x C:\\Users\\Ayse\\AppData /home/ayse/.config"
      )
    ).toBe("/Users/~/Library/x C:\\Users\\~\\AppData /home/~/.config");
  });

  test("should give the same answer when called again (no regex state)", () => {
    expect(redact("token=a token=b")).toBe("token=[gizli] token=[gizli]");
    expect(redact("token=a token=b")).toBe("token=[gizli] token=[gizli]");
  });
});

describe("createDiagnostics", () => {
  test("should write the bundle as readable JSON with defaults", () => {
    expect(
      createDiagnostics({
        program: { name: "Stok", version: "1.2.3" },
        system: { platform: "darwin" },
        createdAt: "2026-11-12T07:05:31.123Z",
      })
    ).toBe(
      `${JSON.stringify(
        {
          format: 1,
          createdAt: "2026-11-12T07:05:31.123Z",
          program: { name: "Stok", version: "1.2.3" },
          system: { platform: "darwin" },
          settings: {},
          extra: {},
          logs: [],
        },
        null,
        2
      )}\n`
    );
  });

  test("should black out every string and every field named like a secret", () => {
    const text = createDiagnostics({
      program: { name: "Stok", version: "1" },
      system: { home: "/Users/ayse/x" },
      settings: {
        apiKey: "abc",
        nested: { password: { deep: "p" }, list: ["a@b.co", 1, null, true] },
        count: 3,
        missing: undefined,
      },
      logs: ["token=abc", "ok"],
      extra: { jobs: [{ id: "x", sessionToken: 5 }] },
      createdAt: "2026-11-12T07:05:31.123Z",
    });
    expect(JSON.parse(text)).toEqual({
      format: 1,
      createdAt: "2026-11-12T07:05:31.123Z",
      program: { name: "Stok", version: "1" },
      system: { home: "/Users/~/x" },
      settings: {
        apiKey: "[gizli]",
        nested: { password: "[gizli]", list: ["[e-posta]", 1, null, true] },
        count: 3,
      },
      extra: { jobs: [{ id: "x", sessionToken: "[gizli]" }] },
      logs: ["token=[gizli]", "ok"],
    });
    expect(text.endsWith("}\n")).toBe(true);
  });
});

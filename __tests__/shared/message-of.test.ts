import { describe, expect, test } from "vitest";

import {
  DEFAULT_LABELS,
  failureText,
  messageOf,
  reasonFirst,
} from "@handijitcom/app-kit";

const UNEXPECTED = DEFAULT_LABELS.errors.unexpected;

describe("messageOf", () => {
  test("should show a Turkish message as it is", () => {
    expect(messageOf(new Error("Stok yetersiz; miktarı azaltın."))).toBe(
      "Stok yetersiz; miktarı azaltın."
    );
    expect(messageOf("  Kayıt bulunamadı.  ")).toBe("Kayıt bulunamadı.");
  });

  test("should show a message without Turkish letters or English words", () => {
    expect(messageOf(new Error("Stok yok"))).toBe("Stok yok");
  });

  test("should answer the fallback for a value that carries no text", () => {
    expect(messageOf(42)).toBe(UNEXPECTED);
    expect(messageOf(null)).toBe(UNEXPECTED);
    expect(messageOf(undefined, "Olmadı")).toBe("Olmadı");
    expect(messageOf({ message: "Kayıt yok" })).toBe(UNEXPECTED);
    expect(messageOf(new Error(""))).toBe(UNEXPECTED);
    expect(messageOf("   ")).toBe(UNEXPECTED);
  });

  test("should unwrap Electron's remote method prefix", () => {
    expect(
      messageOf(
        new Error(
          "Error invoking remote method 'backup:create': Error: Diskte yer kalmadı."
        )
      )
    ).toBe("Diskte yer kalmadı.");
    expect(
      messageOf(
        "Error invoking remote method 'x': TypeError: Dosya açılamadı, sürüm çok yeni."
      )
    ).toBe("Dosya açılamadı, sürüm çok yeni.");
    expect(
      messageOf("Error invoking remote method 'x': Şifre çözülemedi")
    ).toBe("Şifre çözülemedi");
  });

  test("should unwrap main's HANDLER_FAILED detail", () => {
    expect(
      messageOf(
        new Error(
          "Error invoking remote method 'documents:get': Error: [HANDLER_FAILED] documents:get: Belge kesinleşti; değiştirilemez."
        )
      )
    ).toBe("Belge kesinleşti; değiştirilemez.");
    expect(messageOf("[HANDLER_FAILED] a:b: çok satırlı\nmesaj ")).toBe(
      "çok satırlı\nmesaj"
    );
  });

  test("should answer the fallback for the IPC layer's own detail", () => {
    expect(
      messageOf("[HANDLER_FAILED] documents:get: the handler failed")
    ).toBe(UNEXPECTED);
    expect(
      messageOf("[HANDLER_FAILED] documents:get:  the handler failed ", "X")
    ).toBe("X");
  });

  test("should answer the fallback for any other IPC code", () => {
    expect(messageOf("[INVALID_INPUT] documents:get: Miktar geçersiz")).toBe(
      UNEXPECTED
    );
    expect(messageOf("[UNTRUSTED_SENDER] a: Gönderen tanınmadı", "Y")).toBe(
      "Y"
    );
  });

  test("should answer the fallback for main's own general sentence", () => {
    expect(messageOf(new Error(UNEXPECTED), "Kaydedilemedi.")).toBe(
      "Kaydedilemedi."
    );
    expect(messageOf(`[HANDLER_FAILED] a: ${UNEXPECTED}`, "K")).toBe("K");
  });

  test("should answer the fallback for a technical English message", () => {
    expect(
      messageOf(new TypeError("Cannot read properties of undefined"))
    ).toBe(UNEXPECTED);
    expect(messageOf("fetch failed", "F")).toBe("F");
    expect(messageOf("[HANDLER_FAILED] a: network timeout")).toBe(UNEXPECTED);
  });

  test("should keep a Turkish message that holds an English word", () => {
    expect(messageOf("Bağlantı timeout oldu")).toBe("Bağlantı timeout oldu");
  });
});

describe("failureText", () => {
  test("should put a known reason after the summary", () => {
    expect(
      failureText("Yedek alınamadı", new Error("Diskte yer kalmadı."))
    ).toBe("Yedek alınamadı: Diskte yer kalmadı.");
  });

  test("should say nothing changed when the reason is not known", () => {
    expect(failureText("Yedek alınamadı", new Error("boom is undefined"))).toBe(
      `Yedek alınamadı; ${DEFAULT_LABELS.errors.unchanged}`
    );
    expect(failureText("Yedek alınamadı", undefined, "veriniz yerinde.")).toBe(
      "Yedek alınamadı; veriniz yerinde."
    );
  });
});

describe("reasonFirst", () => {
  test("should put a known reason before the summary, ending it with a stop", () => {
    expect(
      reasonFirst(
        "Yedek geri yüklenemedi.",
        new Error("Bu dosya bu programın yedeği değil")
      )
    ).toBe("Bu dosya bu programın yedeği değil. Yedek geri yüklenemedi.");
    expect(reasonFirst("Özet.", "Neden belli!")).toBe("Neden belli! Özet.");
    expect(reasonFirst("Özet.", "Neden mi?")).toBe("Neden mi? Özet.");
    expect(reasonFirst("Özet.", "Neden.")).toBe("Neden. Özet.");
  });

  test("should answer the summary alone when the reason is not known", () => {
    expect(reasonFirst("Yedek geri yüklenemedi.", new Error(UNEXPECTED))).toBe(
      "Yedek geri yüklenemedi."
    );
    expect(reasonFirst("Özet.", 0)).toBe("Özet.");
  });
});

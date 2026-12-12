import { describe, expect, test } from "vitest";

import { DEFAULT_LABELS, mergeLabels } from "@handijitcom/app-kit";

describe("DEFAULT_LABELS", () => {
  test("should write the shell's and the table's counts in Turkish", () => {
    expect(DEFAULT_LABELS.shell.badge(3)).toBe("3 bekleyen");
    expect(DEFAULT_LABELS.table.rows("12", null, false)).toBe("12 kayıt");
    expect(DEFAULT_LABELS.table.rows("200", null, true)).toBe("200+ kayıt");
    expect(DEFAULT_LABELS.table.rows("12", "40", true)).toBe("12 / 40 kayıt");
    expect(DEFAULT_LABELS.table.selected("3")).toBe("3 seçili · ");
  });

  test("should write the scheduler's lines in Turkish", () => {
    const { scheduler } = DEFAULT_LABELS;
    expect(scheduler.lastOk("14:05")).toBe("son: 14:05");
    expect(scheduler.lastFailed("14:05")).toBe("son deneme 14:05, olmadı");
    expect(scheduler.tooltip("Stok", 0)).toBe("Stok");
    expect(scheduler.tooltip("Stok", 2)).toBe(
      "Stok — pencere kapalıyken 2 iş sürüyor"
    );
    expect(scheduler.tooltipRunning("Stok", "Gece yedeği")).toBe(
      "Stok — çalışıyor: Gece yedeği"
    );
  });

  test("should write the features' sentences in Turkish", () => {
    const labels = DEFAULT_LABELS;
    expect(labels.companies.lastOpened("12.11.2026")).toBe(
      "Son açılış 12.11.2026"
    );
    expect(labels.trash.restoreSelected("3")).toBe("3 kaydı geri getir");
    expect(labels.trash.restored("3")).toBe("3 kayıt geri getirildi");
    expect(labels.undo.action("Silme")).toBe("Geri al: Silme");
    expect(labels.undo.done("Silme")).toBe("Geri alındı: Silme");
    expect(labels.keymap.conflict("Kaydet")).toBe("Aynı tuş: Kaydet");
    expect(labels.keymap.reserved("Kopyala")).toBe(
      "Sistemin kısayoluyla çakışıyor (Kopyala)"
    );
    expect(labels.help.version("1.0.0")).toBe("Sürüm 1.0.0");
    expect(labels.firstRun.welcome("Stok")).toBe("Stok kurulumu");
    expect(labels.wizard.step("2", "5")).toBe("Adım 2 / 5");
    expect(labels.kanban.pickedUp("İş 1", "Yapılacak")).toBe(
      "İş 1 alındı, Yapılacak sütununda"
    );
    expect(labels.kanban.moved("İş 1", "Yapılıyor", "2")).toBe(
      "İş 1: Yapılıyor, 2. sıra"
    );
    expect(labels.kanban.dropped("İş 1", "Bitti")).toBe(
      "İş 1 Bitti sütununa bırakıldı"
    );
    expect(labels.kanban.cancelled("İş 1")).toBe("İş 1 yerinde bırakıldı");
    expect(labels.kanban.refused("İş 1", "sınır dolu")).toBe(
      "İş 1 taşınamadı: sınır dolu"
    );
    expect(labels.kanban.limit("3", "5")).toBe("3 / 5");
    expect(labels.sales.notFound("123")).toBe('"123" bulunamadı');
    expect(labels.grid.invalid("Miktar", "sayı girin")).toBe(
      "Miktar: sayı girin"
    );
    expect(labels.grid.pasted("6")).toBe("6 hücre yapıştırıldı");
    expect(labels.returnEntry.progress("2", "9")).toBe("2 / 9 girildi");
    expect(labels.comparison.take("Sol")).toBe("Sol sürümünü al");
    expect(labels.comparison.takeAll("Sağ")).toBe("Tümünde Sağ");
  });

  test("should keep the read-only banner's and the error texts", () => {
    expect(DEFAULT_LABELS.readOnly.label).toBe("Salt okunur kullanım");
    expect(DEFAULT_LABELS.errors.unexpected).toBe(
      "İşlem tamamlanamadı; kayıtlarınız değişmedi. Yeniden deneyin; sürerse programı kapatıp açın."
    );
    expect(DEFAULT_LABELS.diagnostics.included.length).toBe(4);
  });
});

describe("mergeLabels", () => {
  test("should answer the defaults without overrides", () => {
    expect(mergeLabels()).toBe(DEFAULT_LABELS);
  });

  test("should lay overrides over the defaults at any depth", () => {
    const badge = (count: number): string => `${String(count)} new`;
    const labels = mergeLabels({
      shell: { navigation: "Sections", badge },
      scheduler: { runNow: "Run now" },
    });
    expect(labels.shell.navigation).toBe("Sections");
    expect(labels.shell.badge).toBe(badge);
    expect(labels.shell.commands).toBe("Komutlar");
    expect(labels.scheduler.runNow).toBe("Run now");
    expect(labels.scheduler.never).toBe("henüz çalışmadı");
    expect(DEFAULT_LABELS.shell.navigation).toBe("Bölümler");
  });

  test("should lay overrides over another base", () => {
    const base = mergeLabels({ page: { back: "Back" } });
    const labels = mergeLabels({ page: { backHint: "Back (Alt+←)" } }, base);
    expect(labels.page).toEqual({ back: "Back", backHint: "Back (Alt+←)" });
  });
});

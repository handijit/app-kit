import { FormGrid, FormGridItem, Select } from "@handijitcom/ui";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useEffect, useState } from "react";
import type { ReactElement, ReactNode } from "react";
import { flushSync } from "react-dom";
import { beforeEach, describe, expect, test, vi } from "vitest";

import {
  AppKitProvider,
  hasUnsavedWork,
  ReadOnlyProvider,
  WriteFormDialog,
} from "../../lib/react";
import type { WriteFormDialogProps } from "../../lib/react";

const DISCARD = "ui-form-discard";
const onClose = vi.fn();
const onSubmit = vi.fn();

beforeEach(() => {
  vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
  onClose.mockReset();
  onSubmit.mockReset();
});

const settle = (ms = 5): Promise<void> =>
  act(async () => {
    await new Promise((done) => setTimeout(done, ms));
  });

const dialog = (
  children: ReactNode,
  props: Partial<WriteFormDialogProps> = {}
): ReactElement => (
  <AppKitProvider>
    <WriteFormDialog
      isOpen
      onClose={onClose}
      title="Ödeme"
      submitLabel="Kaydet"
      onSubmit={onSubmit}
      {...props}
    >
      {children}
    </WriteFormDialog>
  </AppKitProvider>
);

const Named = ({ initial = "" }: { initial?: string }): ReactElement => {
  const [value, setValue] = useState(initial);
  return (
    <input
      aria-label="Ad"
      value={value}
      onChange={(event) => setValue(event.target.value)}
    />
  );
};

const type = async (label: string, value: string): Promise<void> => {
  const field = screen.getByLabelText(label);
  fireEvent.focusIn(field);
  fireEvent.keyDown(field, { key: "a" });
  fireEvent.change(field, { target: { value } });
  await settle();
};
const press = async (name: string | RegExp): Promise<void> => {
  const button = screen.getByRole("button", { name });
  fireEvent.pointerDown(button);
  fireEvent.click(button);
  await settle();
};
const isAsked = (): boolean => screen.getByTestId(DISCARD).hasAttribute("open");

describe("WriteFormDialog follows what was entered (8.4.1)", () => {
  // Guard: a dialog whose program gave no `isDirty` dropped what was typed without a word.
  test("should ask before Vazgeç drops what was typed", async () => {
    render(dialog(<Named />));
    await settle();
    expect(hasUnsavedWork()).toBe(false);
    await type("Ad", "Çay");
    expect(hasUnsavedWork()).toBe(true);
    await press("Vazgeç");
    expect(onClose).not.toHaveBeenCalled();
    expect(isAsked()).toBe(true);
  });

  // Guard: the question's main button threw away what was typed (ui 4.30).
  test("should save from the question by its main button, and drop only by the other", async () => {
    render(dialog(<Named />));
    await type("Ad", "Çay");
    await press("Vazgeç");
    await press("Kaydet ve kapat");
    expect(onSubmit).toHaveBeenCalledTimes(1);
    await press("Vazgeç");
    await press("Sil ve kapat");
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test("should ask on Escape, by what stands at that moment", async () => {
    render(dialog(<Named />));
    const field = screen.getByLabelText("Ad");
    fireEvent.change(field, { target: { value: "Çay" } });
    fireEvent.keyDown(field, { key: "Escape" });
    fireEvent(
      screen.getByRole("dialog", { name: "Ödeme" }),
      new Event("cancel", { cancelable: true })
    );
    expect(onClose).not.toHaveBeenCalled();
    expect(isAsked()).toBe(true);
  });

  test("should close at once when nothing was entered, and when it was put back", async () => {
    render(dialog(<Named initial="Çay" />));
    await press("Vazgeç");
    expect(onClose).toHaveBeenCalledTimes(1);
    await type("Ad", "Kahve");
    expect(hasUnsavedWork()).toBe(true);
    await type("Ad", "Çay");
    expect(hasUnsavedWork()).toBe(false);
    await press("Vazgeç");
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  test("should not take a default or data that arrives late for an answer", async () => {
    let arrive: (value: string) => void = () => undefined;
    const Late = (): ReactElement => {
      const [value, setValue] = useState("");
      useEffect(() => {
        arrive = setValue;
      }, []);
      return (
        <>
          <p>Kısa bilgi</p>
          <input
            aria-label="Telefon"
            value={value}
            onChange={(event) => setValue(event.target.value)}
          />
          <Named />
        </>
      );
    };
    render(dialog(<Late />));
    // Looked at, moved through, typed into and put back: still nothing was entered.
    fireEvent.pointerDown(screen.getByLabelText("Ad"));
    fireEvent.click(screen.getByLabelText("Ad"));
    fireEvent.keyDown(screen.getByLabelText("Ad"), { key: "Tab" });
    await type("Ad", "x");
    await type("Ad", "");
    fireEvent.click(screen.getByText("Kısa bilgi"));
    act(() => arrive("0532"));
    await settle();
    expect(screen.getByLabelText<HTMLInputElement>("Telefon").value).toBe(
      "0532"
    );
    expect(hasUnsavedWork()).toBe(false);
  });

  // Guard: F8 opened the payment window and Vazgeç asked about changes nobody had made (8.12.1).
  test.each(["keydown", "click"])(
    "should not take the %s that opened it for an answer",
    async (type) => {
      const Opener = (): ReactElement => {
        const [isOpen, setOpen] = useState(false);
        const [lines, setLines] = useState<readonly string[]>([]);
        useEffect(() => {
          const open = (): void => flushSync(() => setOpen(true));
          // Before the document hears it: the form is there while the event is still on its way.
          window.addEventListener(type, open, { capture: true, once: true });
          return () => window.removeEventListener(type, open, true);
        }, []);
        useEffect(() => {
          if (!isOpen) return undefined;
          const timer = setTimeout(() => setLines(["Nakit", "Kart"]), 20);
          return () => clearTimeout(timer);
        }, [isOpen]);
        return (
          <>
            <button type="button">Öde</button>
            {dialog(
              <ul>
                {lines.map((line) => (
                  <li key={line}>
                    <Named initial={line} />
                  </li>
                ))}
              </ul>,
              { isOpen }
            )}
          </>
        );
      };
      render(<Opener />);
      const opener = screen.getByRole("button", { name: "Öde" });
      const event =
        type === "click"
          ? new MouseEvent(type, { bubbles: true })
          : new KeyboardEvent(type, { bubbles: true, key: "F8" });
      // The test environment's events count whole milliseconds.
      await settle();
      fireEvent(opener, event);
      await settle(60);
      expect(screen.getAllByLabelText("Ad")).toHaveLength(2);
      expect(hasUnsavedWork()).toBe(false);
      fireEvent.click(screen.getByRole("button", { name: "Vazgeç" }));
      expect(onClose).toHaveBeenCalledOnce();
    }
  );

  test("should count a tick, a chip, a choice from a list and a day typed by half", async () => {
    const Many = (): ReactElement => {
      const [isOn, setOn] = useState(false);
      const [kind, setKind] = useState("a");
      return (
        <>
          <input type="checkbox" aria-label="Onay" />
          <input type="date" aria-label="Gün" />
          <textarea aria-label="Not" />
          <button
            type="button"
            aria-pressed={isOn}
            onClick={() => setOn(!isOn)}
          >
            Acil
          </button>
          <Select
            label="Tür"
            value={kind}
            onChange={setKind}
            options={[
              { value: "a", label: "Nakit" },
              { value: "b", label: "Kart" },
            ]}
          />
        </>
      );
    };
    render(dialog(<Many />));
    const both = async (go: () => Promise<void>): Promise<void> => {
      await go();
      expect(hasUnsavedWork()).toBe(true);
      await go();
      expect(hasUnsavedWork()).toBe(false);
    };
    await both(async () => {
      fireEvent.click(screen.getByLabelText("Onay"));
      await settle();
    });
    await both(() => press("Acil"));
    const pick = async (name: string): Promise<void> => {
      fireEvent.click(screen.getByRole("combobox", { name: /Tür/ }));
      await settle();
      fireEvent.click(screen.getByRole("option", { name }));
      await settle();
    };
    await pick("Kart");
    expect(hasUnsavedWork()).toBe(true);
    await pick("Nakit");
    expect(hasUnsavedWork()).toBe(false);
    await type("Not", "Kapıda");
    expect(hasUnsavedWork()).toBe(true);
    await type("Not", "");
    const day = screen.getByLabelText("Gün");
    Object.defineProperty(day, "validity", { value: { badInput: true } });
    fireEvent.keyDown(day, { key: "1" });
    await settle();
    expect(hasUnsavedWork()).toBe(true);
  });

  test("should count a line added, and not once it is taken away", async () => {
    const Lines = (): ReactElement => {
      const [lines, setLines] = useState<number[]>([]);
      return (
        <>
          <ul>
            {lines.map((line) => (
              <li key={line}>Satır {line}</li>
            ))}
          </ul>
          <button type="button" onClick={() => setLines([...lines, 1])}>
            Satır ekle
          </button>
          <button type="button" onClick={() => setLines([])}>
            Satırı sil
          </button>
        </>
      );
    };
    render(dialog(<Lines />));
    await press("Satır ekle");
    expect(hasUnsavedWork()).toBe(true);
    await press("Satırı sil");
    expect(hasUnsavedWork()).toBe(false);
  });

  test("should count a file main picked, which comes after the press", async () => {
    let arrive: () => void = () => undefined;
    const Photo = (): ReactElement => {
      const [src, setSrc] = useState<string | null>(null);
      return (
        <>
          <button
            type="button"
            onClick={() => {
              arrive = () => setSrc("data:image/png;base64,AA==");
            }}
          >
            Fotoğraf seç
          </button>
          {src !== null && <img src={src} alt="Ön" />}
        </>
      );
    };
    render(dialog(<Photo />));
    await press("Fotoğraf seç");
    expect(hasUnsavedWork()).toBe(false);
    act(() => arrive());
    await settle();
    expect(hasUnsavedWork()).toBe(true);
  });

  test.each([
    [
      "a chosen file",
      (form: HTMLElement) => {
        fireEvent.change(form.querySelector("input[type=file]") as Element);
      },
    ],
    [
      "a drop",
      (form: HTMLElement) => {
        fireEvent.drop(form);
      },
    ],
    [
      "a drawing",
      (form: HTMLElement) => {
        fireEvent.pointerDown(form.querySelector("canvas") as Element);
      },
    ],
  ])("should count %s for good", async (_name, give) => {
    render(
      dialog(
        <div data-testid="body">
          <input type="file" aria-label="Dosya" />
          <canvas />
        </div>
      )
    );
    give(screen.getByTestId("body"));
    await settle();
    expect(hasUnsavedWork()).toBe(true);
  });

  test("should count what a dialog over it brought, and not one given up", async () => {
    const Over = (): ReactElement => {
      const [isOpen, setOpen] = useState(false);
      const [name, setName] = useState("");
      return (
        <>
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => setOpen(true)}
          >
            Kişi seç
          </button>
          <input aria-label="Kişi" readOnly value={name} />
          {isOpen && (
            <dialog open aria-label="Kişiler">
              <button
                type="button"
                role="option"
                aria-selected="false"
                onClick={() => {
                  setOpen(false);
                  setTimeout(() => setName("Ayşe"), 20);
                }}
              >
                Ayşe
              </button>
              <button
                type="button"
                role="option"
                aria-selected="false"
                onClick={() => setOpen(false)}
              >
                Kapat
              </button>
            </dialog>
          )}
        </>
      );
    };
    render(dialog(<Over />));
    await settle();
    const choose = async (name: string): Promise<void> => {
      await press("Kişi seç");
      fireEvent.click(screen.getByRole("option", { name }));
      await settle(40);
    };
    await choose("Kapat");
    expect(hasUnsavedWork()).toBe(false);
    await choose("Ayşe");
    expect(hasUnsavedWork()).toBe(true);
  });

  test("should ask while the program itself says so, and never while saving or closed", async () => {
    const view = render(dialog(<Named />, { isDirty: true }));
    await settle();
    expect(hasUnsavedWork()).toBe(true);
    view.rerender(dialog(<Named />, { isDirty: true, isSubmitting: true }));
    expect(hasUnsavedWork()).toBe(false);
    view.rerender(dialog(<Named />));
    expect(hasUnsavedWork()).toBe(false);
    await type("Ad", "Çay");
    expect(hasUnsavedWork()).toBe(true);
    view.rerender(dialog(<Named />, { isOpen: false }));
    expect(hasUnsavedWork()).toBe(false);
    // Opened again it starts from what stands in it.
    view.rerender(dialog(<Named />));
    await settle();
    expect(hasUnsavedWork()).toBe(false);
  });

  test("should choose its width from the fields as before", async () => {
    render(
      dialog(
        <FormGrid>
          {["A", "B", "C", "D"].map((label) => (
            <FormGridItem key={label} span={6}>
              <input aria-label={label} />
            </FormGridItem>
          ))}
        </FormGrid>
      )
    );
    await settle();
    expect(screen.getByRole("dialog", { name: "Ödeme" }).className).toContain(
      "compact"
    );
  });

  test("should work while the program is read-only when it writes nothing", async () => {
    const notice = { message: "Süre doldu.", tooltip: "Yalnız okunur" };
    const at = (isWrite: boolean) => (
      <AppKitProvider>
        <ReadOnlyProvider notice={notice}>
          <WriteFormDialog
            isOpen
            onClose={onClose}
            title="Ne yazdırılsın?"
            submitLabel="Yazdır"
            onSubmit={onSubmit}
            isWrite={isWrite}
          >
            <input aria-label="Kopya" />
          </WriteFormDialog>
        </ReadOnlyProvider>
      </AppKitProvider>
    );
    const view = render(at(true));
    await press("Yazdır");
    expect(onSubmit).not.toHaveBeenCalled();
    view.rerender(at(false));
    await press("Yazdır");
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });
});

describe("what is typed stays while the dialog's owner has something to draw (8.7.1)", () => {
  type Rows = readonly string[];
  const setters: { rows: ((rows: Rows) => void) | null } = { rows: null };

  /** A dialog whose owner reads a list: the list arrives while the person types. */
  const Owner = (): ReactElement => {
    const [rows, setRows] = useState<Rows>([]);
    const [name, setName] = useState("");
    const [kind, setKind] = useState("a");
    const [isPrinted, setPrinted] = useState(false);
    useEffect(() => {
      setters.rows = setRows;
    }, []);
    return dialog(
      <>
        <input
          aria-label="Ad"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <select
          aria-label="Tür"
          value={kind}
          onChange={(event) => setKind(event.target.value)}
        >
          <option value="a">Bir</option>
          <option value="b">İki</option>
        </select>
        <output>{rows.join(", ")}</output>
      </>,
      {
        footerNote: (
          <input
            type="checkbox"
            aria-label="Yazdır"
            checked={isPrinted}
            onChange={(event) => setPrinted(event.target.checked)}
          />
        ),
      }
    );
  };

  /**
   * A browser lets React draw between two listeners of one event; jsdom does not. This listener
   * comes after the dialog's and before React's, and draws what is waiting by then.
   */
  const drawBetween = (type: string): (() => void) => {
    const draw = (): void => flushSync(() => undefined);
    document.addEventListener(type, draw, true);
    return () => document.removeEventListener(type, draw, true);
  };

  const withoutAct = async (run: () => Promise<void>): Promise<void> => {
    const env = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
    const before = env.IS_REACT_ACT_ENVIRONMENT;
    env.IS_REACT_ACT_ENVIRONMENT = false;
    try {
      await run();
    } finally {
      env.IS_REACT_ACT_ENVIRONMENT = before;
    }
  };
  const later = (): Promise<void> =>
    new Promise((done) => setTimeout(done, 30));
  const setNative = (
    element: HTMLInputElement | HTMLSelectElement,
    value: string
  ): void => {
    Object.getOwnPropertyDescriptor(
      Object.getPrototypeOf(element) as object,
      "value"
    )?.set?.call(element, value);
  };

  // Guard: the first letter typed into a dialog just opened was lost ("eriyodik bakım").
  test("should keep a letter typed while a list is on its way", async () => {
    render(<Owner />);
    await settle();
    const stop = drawBetween("input");
    const field = screen.getByLabelText<HTMLInputElement>("Ad");
    await withoutAct(async () => {
      setters.rows?.(["bir"]);
      setNative(field, "P");
      field.dispatchEvent(new Event("input", { bubbles: true }));
      await later();
      expect(field.value).toBe("P");
      expect(screen.getByText("bir")).toBeTruthy();
      expect(hasUnsavedWork()).toBe(true);
    });
    stop();
  });

  test("should keep a choice made while a list is on its way", async () => {
    render(<Owner />);
    await settle();
    const stops = [drawBetween("input"), drawBetween("change")];
    const field = screen.getByLabelText<HTMLSelectElement>("Tür");
    await withoutAct(async () => {
      setters.rows?.(["iki"]);
      setNative(field, "b");
      field.dispatchEvent(new Event("input", { bubbles: true }));
      field.dispatchEvent(new Event("change", { bubbles: true }));
      await later();
      expect(field.value).toBe("b");
      expect(hasUnsavedWork()).toBe(true);
    });
    stops.forEach((stop) => stop());
  });

  test("should keep a tick beside the buttons while a list is on its way", async () => {
    render(<Owner />);
    await settle();
    const box = screen.getByLabelText<HTMLInputElement>("Yazdır");
    const field = screen.getByLabelText<HTMLInputElement>("Ad");
    await withoutAct(async () => {
      setNative(field, "P");
      field.dispatchEvent(new Event("input", { bubbles: true }));
      setters.rows?.(["üç"]);
      box.click();
      await later();
      expect(box.checked).toBe(true);
    });
  });
});

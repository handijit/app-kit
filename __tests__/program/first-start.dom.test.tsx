import { act, fireEvent, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import type { ReactElement } from "react";

import { hasUnsavedWork } from "@handijitcom/app-kit/react";
import { FirstStart } from "../../lib/program-react";
import type { FirstStartSetup } from "../../lib/program-react";
import {
  press,
  programWith,
  refusal,
  renderProgram,
  type,
} from "./engine-support";

const settle = async (): Promise<void> => {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
};

const DUE = { due: true, company: { name: "Firmam" } };

const setup = async (
  answers: Record<string, unknown>,
  own: Partial<FirstStartSetup> | null = null
) => {
  const save = vi.fn(async (chosen: readonly string[], call: unknown) => {
    await (call as (channel: string, input: unknown) => Promise<unknown>)(
      "sector.choose",
      { chosen }
    );
  });
  const done = vi.fn();
  const program = programWith({ "shell.firstRun": DUE, ...answers });
  const parts: { setup?: FirstStartSetup } =
    own === null
      ? {}
      : {
          setup: {
            label: "İşletmenin türü",
            options: [
              { value: "hair", label: "Kuaför", description: "Saç ve bakım" },
              { value: "spa", label: "Spa" },
            ],
            save,
            ...own,
          },
        };
  const Start = (): ReactElement => (
    <FirstStart
      name="Salon"
      glyph="bookmarked-page"
      objects="müşteriler ve randevular"
      done={done}
      {...parts}
    />
  );
  renderProgram(program, <Start />);
  await settle();
  return { program, save, done };
};

const next = (): Promise<void> => press("İleri");
const finish = (): Promise<void> => press("Bitir");
const skip = (): HTMLElement | null =>
  screen.queryByRole("button", { name: "Şimdilik geç" });

describe("FirstStart", () => {
  test("should keep the kind, the company's name and the sample, then open", async () => {
    const { program, save, done } = await setup(
      {},
      { description: "Kelimeler buna göre seçilir." }
    );
    // The kind has no default, so it cannot be skipped.
    expect(skip()).toBeNull();
    await next();
    expect(screen.getByText("Birini seçin.")).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: /Spa/ }));
    fireEvent.click(screen.getByRole("radio", { name: /Kuaför/ }));
    await next();
    expect(hasUnsavedWork()).toBe(false);
    type(/^Firma adı/, " Ayşe Kuaför ");
    expect(hasUnsavedWork()).toBe(true);
    await next();
    expect(
      screen.getByText(/Örnek müşteriler ve randevular eklenir\./)
    ).toBeTruthy();
    await finish();
    expect(save).toHaveBeenCalledWith(["hair"], expect.any(Function));
    expect(program.inputs("sector.choose")).toEqual([{ chosen: ["hair"] }]);
    expect(program.inputs("core.company.save")).toEqual([
      { name: "Ayşe Kuaför" },
    ]);
    expect(program.inputs("sample.load")).toHaveLength(1);
    expect(program.inputs("shell.firstRun.done")).toHaveLength(1);
    expect(done).toHaveBeenCalledTimes(1);
  });

  test("should let several kinds be chosen", async () => {
    const { save } = await setup({}, { multiple: true });
    await next();
    expect(screen.getByText("En az birini seçin.")).toBeTruthy();
    fireEvent.click(screen.getByRole("checkbox", { name: /Kuaför/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: /Spa/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: /Kuaför/ }));
    await next();
    type(/^Firma adı/, "Kara Oto");
    await next();
    await finish();
    expect(save).toHaveBeenCalledWith(["spa"], expect.any(Function));
  });

  // Guard: an empty name was let through and the documents said "Firmam".
  test("should not go on without the company's name, and start empty", async () => {
    const { program, done } = await setup({});
    const name = (): HTMLElement => screen.getByLabelText(/^Firma adı/);
    expect(name().getAttribute("placeholder")).toBeNull();
    type(/^Firma adı/, "   ");
    await next();
    expect(name().getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(name());
    expect(
      screen.getAllByText("Firmanızın adını yazın.").length
    ).toBeGreaterThan(0);
    type(/^Firma adı/, "Kara Oto");
    expect(name().getAttribute("aria-invalid")).not.toBe("true");
    await next();
    fireEvent.click(screen.getByRole("radio", { name: /Boş başla/ }));
    await finish();
    expect(program.inputs("core.company.save")).toEqual([{ name: "Kara Oto" }]);
    expect(program.inputs("sample.load")).toEqual([]);
    expect(done).toHaveBeenCalledTimes(1);
  });

  test("should not do again what an earlier try finished", async () => {
    let isBroken = true;
    const { program, done } = await setup({
      "shell.firstRun.done": () => {
        if (isBroken) throw new Error("ipc");
        return true;
      },
    });
    type(/^Firma adı/, "Bir");
    await next();
    await finish();
    expect(done).not.toHaveBeenCalled();
    isBroken = false;
    await finish();
    expect(program.inputs("sample.load")).toHaveLength(1);
    expect(program.inputs("core.company.save")).toHaveLength(1);
    expect(done).toHaveBeenCalledTimes(1);
  });

  test("should skip with the program's defaults, and stay when that fails", async () => {
    let isBroken = true;
    const { program, save, done } = await setup(
      {
        "shell.firstRun.done": () =>
          isBroken ? refusal("Dosya yazılamadı.") : true,
      },
      { initial: ["hair"] }
    );
    fireEvent.click(skip() as HTMLElement);
    await settle();
    expect(screen.getByText("Dosya yazılamadı.")).toBeTruthy();
    expect(done).not.toHaveBeenCalled();
    isBroken = false;
    fireEvent.click(skip() as HTMLElement);
    await settle();
    expect(save).toHaveBeenCalledTimes(1);
    expect(program.inputs("sample.load")).toEqual([]);
    expect(program.inputs("core.company.save")).toEqual([]);
    expect(done).toHaveBeenCalledTimes(1);
  });

  test("should skip a program without a kind", async () => {
    const { done } = await setup({
      "shell.firstRun": { due: true },
    });
    fireEvent.click(skip() as HTMLElement);
    await settle();
    expect(done).toHaveBeenCalledTimes(1);
  });

  test("should pass a file that was started already", async () => {
    const { done } = await setup({ "shell.firstRun": { due: false } });
    expect(done).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("heading")).toBeNull();
  });

  test("should say a file it could not read and try again", async () => {
    let isBroken = true;
    const { done } = await setup({
      "shell.firstRun": () => {
        if (isBroken) throw new Error("disk");
        return DUE;
      },
    });
    expect(done).not.toHaveBeenCalled();
    isBroken = false;
    await press("Yeniden dene");
    expect(screen.getByText("Salon kurulumu", { selector: "h1" })).toBeTruthy();
  });
});

describe("FirstStart's company field under another name", () => {
  const missingOf = async (
    texts: NonNullable<Parameters<typeof FirstStart>[0]["texts"]>
  ): Promise<string | null> => {
    renderProgram(
      programWith({ "shell.firstRun": DUE }),
      <FirstStart
        name="Kurs"
        glyph="bookmarked-page"
        objects="öğrenciler"
        done={vi.fn()}
        texts={texts}
      />
    );
    await settle();
    await next();
    return screen.getAllByText(/yazın\.|bırakılamaz\.|gerekli\./u)[0]
      ?.textContent as string;
  };

  test("should say what is missing by the name the field has", async () => {
    expect(await missingOf({ companyName: "Kurum adı" })).toBe(
      "Kurum adını yazın."
    );
  });

  test("should say it of a name that ends otherwise, and in the program's own words", async () => {
    expect(await missingOf({ companyName: "Unvan" })).toBe(
      "Unvan boş bırakılamaz."
    );
    document.body.innerHTML = "";
    expect(
      await missingOf({
        companyName: "Unvan",
        companyMissing: "Unvan gerekli.",
      })
    ).toBe("Unvan gerekli.");
  });
});

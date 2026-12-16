import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import type { ReactElement } from "react";
import { afterEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({ prepare: vi.fn() }));
vi.mock("../../lib/react/company-logo/prepare-logo", async (original) => ({
  ...(await original<object>()),
  prepareLogo: mocks.prepare,
}));

import { CompanyLogoField } from "../../lib/react";
import { renderUi } from "../react-screens/ui";

const Field = ({
  initial = null,
  save = async () => undefined,
}: {
  initial?: string | null;
  save?: (logo: string | null) => Promise<void>;
}): ReactElement => {
  const [logo, setLogo] = useState(initial);
  return (
    <CompanyLogoField
      value={logo}
      testId="logo"
      onChange={async (next) => {
        await save(next);
        setLogo(next);
      }}
    />
  );
};

const choose = (file: File | undefined) =>
  act(async () => {
    const input = document.querySelector(
      'input[type="file"]'
    ) as HTMLInputElement;
    Object.defineProperty(input, "files", {
      configurable: true,
      value: file === undefined ? [] : [file],
    });
    fireEvent.change(input);
  });

afterEach(() => mocks.prepare.mockReset());

describe("CompanyLogoField (4.4)", () => {
  test("offers Logo yükle, keeps the prepared file, previews it, changes and removes it", async () => {
    mocks.prepare.mockResolvedValue("data:image/png;base64,AAA");
    const save = vi.fn(async () => undefined);
    renderUi(<Field save={save} />);
    expect(screen.getByText(/yalnız yazdırılan belgelerde/)).toBeTruthy();
    const input = document.querySelector(
      'input[type="file"]'
    ) as HTMLInputElement;
    expect(input.accept).toBe("image/png,image/jpeg,image/svg+xml,.svg");
    const click = vi.spyOn(input, "click");
    fireEvent.click(screen.getByRole("button", { name: "Logo yükle" }));
    expect(click).toHaveBeenCalled();
    await choose(new File(["x"], "logo.png", { type: "image/png" }));
    expect(save).toHaveBeenLastCalledWith("data:image/png;base64,AAA");
    expect(
      (screen.getByRole("img", { name: "Firma logosu" }) as HTMLImageElement)
        .src
    ).toBe("data:image/png;base64,AAA");
    expect(screen.getByRole("button", { name: "Değiştir" })).toBeTruthy();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Kaldır" }));
    });
    expect(save).toHaveBeenLastCalledWith(null);
    expect(screen.queryByRole("img")).toBeNull();
  });

  test("says why a file cannot be used, and why the logo was not kept; no file, nothing", async () => {
    mocks.prepare.mockRejectedValueOnce(new Error("not an image"));
    const save = vi.fn(async () => {
      throw new Error("disk");
    });
    renderUi(<Field save={save} initial="data:image/png;base64,B" />);
    await choose(undefined);
    expect(mocks.prepare).not.toHaveBeenCalled();
    await choose(new File(["x"], "a.txt", { type: "text/plain" }));
    expect(screen.getByRole("alert").textContent).toContain(
      "Bu dosya kullanılamıyor"
    );
    expect(save).not.toHaveBeenCalled();
    mocks.prepare.mockResolvedValueOnce("data:image/png;base64,C");
    await choose(new File(["x"], "b.png", { type: "image/png" }));
    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toBe(
        "Logo kaydedilemedi. Yeniden deneyin."
      )
    );
  });
});

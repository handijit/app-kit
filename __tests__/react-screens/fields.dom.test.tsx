import { act, fireEvent, screen } from "@testing-library/react";
import { useState } from "react";
import type { ReactElement } from "react";
import { afterEach, describe, expect, test, vi } from "vitest";

import {
  Reference,
  SignatureField,
  tourTargets,
  WholeNumberInput,
} from "../../lib/react";
import { violationsInBothThemes } from "../support/dom";
import { renderUi as renderPlain } from "./ui";

/** In the page's landmark, as a program draws it. */
const renderUi = (ui: ReactElement): ReturnType<typeof renderPlain> => {
  const drawn = renderPlain(<main>{ui}</main>);
  return {
    ...drawn,
    rerender: (next) => drawn.rerender(<main>{next as ReactElement}</main>),
  };
};

afterEach(() => vi.restoreAllMocks());

describe("Reference", () => {
  test("should be a link, plain text or a dash", () => {
    const onOpen = vi.fn();
    const { container, rerender } = renderUi(
      <Reference text="34 ABC 123" onOpen={onOpen} />
    );
    fireEvent.click(screen.getByRole("button", { name: "34 ABC 123" }));
    expect(onOpen).toHaveBeenCalledTimes(1);
    rerender(<Reference text="34 ABC 123" />);
    expect(screen.queryByRole("button")).toBeNull();
    expect(container.textContent).toBe("34 ABC 123");
    for (const text of [null, undefined, ""]) {
      rerender(<Reference text={text} onOpen={onOpen} />);
      expect(container.textContent).toBe("–");
    }
  });
});

describe("WholeNumberInput", () => {
  const Kilometres = ({
    onValue,
    initial = "48250",
  }: {
    onValue: (value: string) => void;
    initial?: string;
  }): ReactElement => {
    const [value, setValue] = useState(initial);
    return (
      <WholeNumberInput
        aria-label="Kilometre"
        value={value}
        unit="km"
        onChange={(next) => {
          onValue(next);
          setValue(next);
        }}
      />
    );
  };

  test("should group the number at rest and give its digits", () => {
    const onValue = vi.fn();
    const { container } = renderUi(<Kilometres onValue={onValue} />);
    const input = screen.getByRole<HTMLInputElement>("textbox", {
      name: "Kilometre",
    });
    expect(input.value).toBe("48.250");
    expect(container.textContent).toContain("km");
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "51000" } });
    fireEvent.blur(input);
    expect(onValue).toHaveBeenLastCalledWith("51000");
    expect(input.value).toBe("51.000");
    fireEvent.change(input, { target: { value: "" } });
    fireEvent.blur(input);
    expect(onValue).toHaveBeenLastCalledWith("");
  });

  test("should read a grouped value and show nothing for one that is no number", () => {
    const { unmount } = renderUi(
      <Kilometres onValue={vi.fn()} initial="48.250" />
    );
    expect(screen.getByRole<HTMLInputElement>("textbox").value).toBe("48.250");
    unmount();
    renderUi(
      <WholeNumberInput aria-label="Adet" value="yok" onChange={vi.fn()} />
    );
    expect(screen.getByRole<HTMLInputElement>("textbox").value).toBe("");
  });
});

describe("SignatureField", () => {
  const sign = (canvas: Element): void => {
    fireEvent.pointerDown(canvas, { button: 0, pointerId: 1, isPrimary: true });
    fireEvent.pointerMove(canvas, { pointerId: 1, isPrimary: true });
    fireEvent.pointerUp(canvas, { pointerId: 1, isPrimary: true });
  };

  test("should give the picture after each stroke and nothing once it is cleared", async () => {
    vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue(
      "data:image/png;base64,AA=="
    );
    HTMLCanvasElement.prototype.setPointerCapture = vi.fn();
    const onChange = vi.fn();
    const { container } = renderUi(
      <SignatureField
        label="Müşterinin imzası"
        onChange={onChange}
        hint="Teslim alan kişi imzalar."
        isRequired
        testId="signature"
      />
    );
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByText("Müşterinin imzası")).toBeTruthy();
    expect(await violationsInBothThemes()).toEqual([]);
    const canvas = container.querySelector("canvas") as HTMLCanvasElement;
    act(() => sign(canvas));
    expect(onChange).toHaveBeenLastCalledWith("data:image/png;base64,AA==");
    fireEvent.click(screen.getByRole("button", { name: "Temizle" }));
    expect(onChange).toHaveBeenLastCalledWith(null);
  });

  test("should say what is missing under the field, and draw nothing while disabled", () => {
    const onChange = vi.fn();
    const { container } = renderUi(
      <SignatureField onChange={onChange} error="İmza alınmadı." isDisabled />
    );
    expect(screen.getByText("İmza alınmadı.")).toBeTruthy();
    expect(container.querySelector('[aria-invalid="true"]')).not.toBeNull();
    act(() => sign(container.querySelector("canvas") as HTMLCanvasElement));
    expect(onChange).not.toHaveBeenCalled();
  });

  test("should be named by the kit's word and described only when there is something to say", () => {
    const { container } = renderUi(<SignatureField onChange={vi.fn()} />);
    expect(screen.getByText("İmza")).toBeTruthy();
    expect(container.querySelector('[aria-invalid="true"]')).toBeNull();
  });
});

describe("tourTargets", () => {
  const PAGE = `
    <nav><a>Müşteriler</a><button aria-label="Ayarlar">x</button></nav>
    <div class="hd-shell-bar__end"><button>Yeni  iş</button></div>
    <div class="hd-page__actions"><button>Müsaitlik sor</button></div>
    <div class="hd-tpl hd-tpl--record">
      <header id="header"><button>Yazdır</button><button id="next">Tamamla</button></header>
      <button role="tab" id="tab">Kalemler (açık)2</button>
      <button role="tab">Kalemler (açık) eski</button>
    </div>
    <div data-ui-tour><button>Tamamla</button><button>İleri</button><input placeholder="Ara"></div>
    <input id="search" placeholder="Ara">
    <table><thead><tr><th id="column">Borç</th></tr></thead>
    <tbody><tr data-row-index="0" id="row"><td><button id="link">Ayşe</button></td></tr></tbody></table>`;
  const id = (element: Element | null): string | undefined => element?.id;

  test("should find what the user reads, never the tour's own card", () => {
    document.body.innerHTML = PAGE;
    expect(tourTargets.menu("Müşteriler")()?.tagName).toBe("A");
    expect(tourTargets.menu("Ayarlar")()?.tagName).toBe("BUTTON");
    expect(tourTargets.action("Yeni iş")()).not.toBeNull();
    expect(tourTargets.action("Müsaitlik sor")()).not.toBeNull();
    expect(id(tourTargets.button("Tamamla")())).toBe("next");
    expect(tourTargets.button("İleri")()).toBeNull();
    // Guard: a name with a bracket was read as a pattern and threw or missed.
    expect(id(tourTargets.tab("Kalemler (açık)")())).toBe("tab");
    expect(tourTargets.tab("Yok")()).toBeNull();
    expect(id(tourTargets.firstRow())).toBe("link");
    expect(id(tourTargets.listRow())).toBe("row");
    expect(id(document.querySelector(tourTargets.recordHeader))).toBe("header");
    expect(id(tourTargets.nextStep())).toBe("next");
    expect(id(tourTargets.search("Ara")())).toBe("search");
    expect(tourTargets.search("Bul")()).toBeNull();
    expect(id(tourTargets.column("Borç")())).toBe("column");
  });

  test("should open the first record past a cell typed in its place", () => {
    document.body.innerHTML =
      '<table><tbody><tr data-row-index="0"><td><button data-ui-cell-stop id="typed">P-01</button></td><td><button id="link">Balata</button></td></tr></tbody></table>';
    expect(id(tourTargets.firstRow())).toBe("link");
  });

  test("should answer null while the screen is not there, and a plain cell without a link", () => {
    document.body.innerHTML =
      '<table><tbody><tr data-row-index="0"><td id="cell">Ayşe</td></tr></tbody></table>';
    expect(id(tourTargets.firstRow())).toBe("cell");
    expect(tourTargets.nextStep()).toBeNull();
    document.body.innerHTML = "";
    expect(tourTargets.firstRow()).toBeNull();
    expect(tourTargets.listRow()).toBeNull();
  });
});

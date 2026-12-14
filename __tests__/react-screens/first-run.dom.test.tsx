import { act, fireEvent, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import { FirstRun } from "../../lib/react";
import type { WizardStep } from "../../lib/react";
import { violationsInBothThemes } from "../support/dom";
import { renderUi } from "./ui";

const STEPS: WizardStep[] = [
  {
    id: "company",
    label: "Firma",
    render: () => <input aria-label="Firma adı" />,
  },
  {
    id: "backup",
    label: "Yedek klasörü",
    isOptional: true,
    render: () => <p>Yedekler Belgeler klasörüne alınır.</p>,
  },
];

describe("FirstRun", () => {
  test("should welcome the user to the program and walk the steps to the finish", async () => {
    const onFinish = vi.fn();
    const onStepChange = vi.fn();
    renderUi(
      <FirstRun
        programName="Stok Takip"
        steps={STEPS}
        onFinish={onFinish}
        onStepChange={onStepChange}
      />
    );
    expect(screen.getByRole("main").className).toBe("hd-first-run");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
      "Stok Takip kurulumu"
    );
    expect(
      document.querySelector(".hd-first-run__description")?.textContent
    ).toBe(
      "Birkaç adımda programı işletmenize göre ayarlayın. Her ayar sonradan Ayarlar'dan değişir."
    );
    expect(screen.queryByRole("button", { name: "Şimdilik geç" })).toBeNull();
    expect(screen.getByRole("textbox", { name: "Firma adı" }).tagName).toBe(
      "INPUT"
    );
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "İleri" }));
      await Promise.resolve();
    });
    expect(onStepChange).toHaveBeenCalledWith(1);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Bitir" }));
      await Promise.resolve();
    });
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  test("should show the program's logo beside the welcome, hidden from the reader", () => {
    renderUi(
      <FirstRun
        programName="Stok Takip"
        logo={<svg data-testid="logo" />}
        steps={STEPS}
        onFinish={() => undefined}
      />
    );
    const logo = screen.getByTestId("logo").parentElement as HTMLElement;
    expect(logo.className).toBe("hd-first-run__logo");
    expect(logo.getAttribute("aria-hidden")).toBe("true");
    expect(logo.nextElementSibling?.textContent).toBe("Stok Takip kurulumu");
    expect(document.querySelector(".hd-first-run__brand")).not.toBeNull();
  });

  test("should show the step the program keeps and let the user skip", () => {
    const onSkip = vi.fn();
    renderUi(
      <FirstRun
        programName="Stok Takip"
        steps={STEPS}
        stepIndex={1}
        onFinish={() => undefined}
        onSkip={onSkip}
      />
    );
    expect(
      screen.getByText("Yedekler Belgeler klasörüne alınır.").tagName
    ).toBe("P");
    fireEvent.click(screen.getByRole("button", { name: "Şimdilik geç" }));
    expect(onSkip).toHaveBeenCalledTimes(1);
  });

  test.each([
    ["without a skip", undefined],
    ["with a skip", () => undefined],
  ])("should pass axe in both themes %s", async (_, onSkip) => {
    renderUi(
      <FirstRun
        programName="Stok Takip"
        steps={STEPS}
        onFinish={() => undefined}
        onSkip={onSkip}
      />
    );
    expect(await violationsInBothThemes()).toEqual([]);
  });
});

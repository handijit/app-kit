import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import { COMPANY_CHANNELS } from "@handijitcom/engine-kit";

const mocks = vi.hoisted(() => ({
  prepare: vi.fn(async () => "data:image/png;base64,NEW"),
}));
vi.mock("../../lib/react/company-logo/prepare-logo", async (original) => ({
  ...(await original<object>()),
  prepareLogo: mocks.prepare,
}));

import { CompanyLogoSettings } from "../../lib/program-react";
import { LOGO_CHANNELS } from "../../lib/program-react/company-logo-settings";
import { ProgramStateProvider } from "../../lib/program-react/program-context";
import { createProgramClient } from "../../lib/index";
import { AppKitProvider } from "../../lib/react";

const frame = (
  invoke: (channel: string, input?: unknown) => Promise<unknown>,
  testId: string | null = "logo"
) => (
  <AppKitProvider>
    <ProgramStateProvider client={createProgramClient({ invoke })}>
      {testId === null ? (
        <CompanyLogoSettings />
      ) : (
        <CompanyLogoSettings testId={testId} />
      )}
    </ProgramStateProvider>
  </AppKitProvider>
);

describe("CompanyLogoSettings (4.4)", () => {
  test("names engine-kit's logo channels", () => {
    expect(LOGO_CHANNELS).toEqual({
      logo: COMPANY_CHANNELS.logo,
      saveLogo: COMPANY_CHANNELS.saveLogo,
    });
  });

  test("reads the kept logo, keeps a new one over the company's channels", async () => {
    const invoke = vi.fn(async (channel: string, input?: unknown) => {
      if (channel === "program:seen") return [];
      const call = input as {
        channel: string;
        input?: { logo: string | null };
      };
      if (call.channel === COMPANY_CHANNELS.logo)
        return "data:image/png;base64,OLD";
      return call.input?.logo ?? null;
    });
    render(frame(invoke));
    expect(
      document.querySelector(".ui-skeleton, [class*='skeleton']")
    ).toBeTruthy();
    expect(
      (
        (await screen.findByRole("img", {
          name: "Firma logosu",
        })) as HTMLImageElement
      ).src
    ).toBe("data:image/png;base64,OLD");
    await act(async () => {
      const input = document.querySelector(
        'input[type="file"]'
      ) as HTMLInputElement;
      Object.defineProperty(input, "files", {
        value: [new File(["x"], "a.png", { type: "image/png" })],
      });
      fireEvent.change(input);
    });
    expect(invoke).toHaveBeenCalledWith("program:invoke", {
      channel: COMPANY_CHANNELS.saveLogo,
      input: { logo: "data:image/png;base64,NEW" },
    });
    expect((screen.getByRole("img") as HTMLImageElement).src).toBe(
      "data:image/png;base64,NEW"
    );
  });

  test("offers Logo yükle when the logo cannot be read, and stops when it goes away", async () => {
    let finish: (value: unknown) => void = () => undefined;
    const slow = vi.fn((channel: string) =>
      channel === "program:seen"
        ? Promise.resolve([])
        : new Promise((resolve) => {
            finish = resolve;
          })
    );
    const { unmount } = render(frame(slow));
    unmount();
    await act(async () => finish("x"));
    render(
      frame(
        async (channel) =>
          channel === "program:seen" ? [] : Promise.reject(new Error("x")),
        null
      )
    );
    expect(
      await screen.findByRole("button", { name: "Logo yükle" })
    ).toBeTruthy();
  });
});

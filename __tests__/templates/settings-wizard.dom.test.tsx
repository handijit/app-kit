import { afterEach, describe, expect, test, vi } from "vitest";

import { SettingsPage, Wizard } from "../../lib/react";
import { isDevelopment } from "../../lib/react/templates/settings-section-context";
import { renderUi } from "../react-screens/ui";

const steps = [
  { id: "a", label: "Dosya", render: () => <p>Dosya</p> },
  { id: "b", label: "Eşleme", render: () => <p>Eşleme</p> },
];

const page = (content: React.ReactNode) => (
  <SettingsPage
    sections={[{ id: "import", label: "İçe aktarma", content }]}
    current="import"
    onSelect={() => undefined}
  />
);

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("a wizard in a settings section", () => {
  test("should warn the program's author in a development build", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    renderUi(
      page(
        <Wizard
          title="Ürün aktar"
          steps={steps}
          onFinish={vi.fn()}
          onCancel={vi.fn()}
        />
      )
    );
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]?.[0]).toMatch(
      /settings section "import".*never holds a wizard.*its own page/u
    );
  });

  test("should say nothing outside a settings section or in production", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    renderUi(
      <Wizard
        title="Ürün aktar"
        steps={steps}
        onFinish={vi.fn()}
        onCancel={vi.fn()}
      />
    );
    renderUi(page(<p>Ayar</p>));
    vi.stubEnv("NODE_ENV", "production");
    renderUi(
      page(
        <Wizard
          title="Ürün aktar"
          steps={steps}
          onFinish={vi.fn()}
          onCancel={vi.fn()}
        />
      )
    );
    expect(warn).not.toHaveBeenCalled();
  });

  test("should count a page without the bundler's NODE_ENV as production", () => {
    expect(isDevelopment()).toBe(true);
    vi.stubGlobal("process", {});
    expect(isDevelopment()).toBe(false);
  });
});

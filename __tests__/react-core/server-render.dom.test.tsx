import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";

import { AppKitProvider, UnsavedWorkGuard, Wizard } from "../../lib/react";

describe("a screen drawn on the server", () => {
  // The packages' smoke tests draw their screens this way: a store without a server snapshot throws.
  test("a wizard and the unsaved work guard are drawn", () => {
    const html = renderToStaticMarkup(
      <AppKitProvider>
        <UnsavedWorkGuard />
        <Wizard
          title="Gün sonu"
          steps={[
            {
              id: "only",
              label: "Sayım",
              render: () => <p>Kasayı sayın</p>,
            },
          ]}
          onFinish={() => undefined}
        />
      </AppKitProvider>
    );
    expect(html).toContain("Kasayı sayın");
  });
});

import { renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, test, vi } from "vitest";

import { createProgramClient } from "../../lib/index";
import { useDocumentActions } from "../../lib/program-react";
import { ProgramStateProvider } from "../../lib/program-react/program-context";

describe("useDocumentActions", () => {
  test("should print and save the document over the built-in channels", async () => {
    const invoke = vi.fn(async (channel: string) =>
      channel === "document:print"
        ? { printed: true, error: null }
        : channel === "document:save-pdf"
          ? { fileName: "a.pdf", error: null }
          : channel === "document:preview"
            ? { url: "hd-doc://preview/t" }
            : null
    );
    const client = createProgramClient({ invoke });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <ProgramStateProvider client={client} defaultFeatures={[]}>
        {children}
      </ProgramStateProvider>
    );
    const { result, rerender } = renderHook(() => useDocumentActions(), {
      wrapper,
    });
    const first = result.current;
    rerender();
    // Stable: a preview asks main for an address only when its document changes.
    expect(result.current).toBe(first);
    expect(await result.current.loadPreview("<p>Fiş</p>")).toBe(
      "hd-doc://preview/t"
    );
    expect(invoke).toHaveBeenCalledWith("document:preview", {
      html: "<p>Fiş</p>",
    });
    const print = {
      html: "<p>Fiş</p>",
      title: "Fiş",
      widthMm: 80,
      heightMm: 120,
    };
    const pdf = {
      html: "<p>Fiş</p>",
      fileName: "fis",
      widthMm: 80,
      heightMm: 120,
    };
    expect(await result.current.onPrint(print)).toEqual({
      printed: true,
      error: null,
    });
    expect(await result.current.onSavePdf(pdf)).toEqual({
      fileName: "a.pdf",
      error: null,
    });
    expect(invoke).toHaveBeenCalledWith("document:print", print);
    expect(invoke).toHaveBeenCalledWith("document:save-pdf", pdf);
  });
});

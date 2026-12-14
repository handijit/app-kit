import { renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, test, vi } from "vitest";

import { createProgramClient } from "../../lib/index";
import { useDocumentActions } from "../../lib/react";
import { ProgramStateProvider } from "../../lib/react/frame/program-context";

describe("useDocumentActions", () => {
  test("should print and save the document over the built-in channels", async () => {
    const invoke = vi.fn(async (channel: string) =>
      channel === "document:print"
        ? { printed: true, error: null }
        : channel === "document:save-pdf"
          ? { fileName: "a.pdf", error: null }
          : null
    );
    const client = createProgramClient({ invoke });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <ProgramStateProvider client={client} defaultFeatures={[]}>
        {children}
      </ProgramStateProvider>
    );
    const { result } = renderHook(() => useDocumentActions(), { wrapper });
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

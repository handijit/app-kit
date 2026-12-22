import { fireEvent, render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";

import { AppKitProvider, WriteButton } from "../../lib/react";

test("should send its form only when it says so", () => {
  const onSubmit = vi.fn((event: { preventDefault: () => void }) =>
    event.preventDefault()
  );
  render(
    <AppKitProvider>
      <form onSubmit={onSubmit}>
        <WriteButton>Add</WriteButton>
        <WriteButton type="submit">Save</WriteButton>
      </form>
    </AppKitProvider>
  );
  fireEvent.click(screen.getByRole("button", { name: "Add" }));
  expect(onSubmit).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(onSubmit).toHaveBeenCalledTimes(1);
});

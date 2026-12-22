import { fireEvent, screen } from "@testing-library/react";
import { useState } from "react";
import type { ReactElement } from "react";
import { describe, expect, test, vi } from "vitest";

import { ListDetail } from "../../lib/react";
import type { ListDetailProps } from "../../lib/react";
import { violationsInBothThemes } from "../support/dom";
import { renderPattern } from "./support";

type Student = { id: string; name: string };

const STUDENTS: Student[] = [
  { id: "s1", name: "Ayşe" },
  { id: "s2", name: "Mehmet" },
  { id: "s3", name: "Zeynep" },
];

const COLUMNS = [
  {
    key: "name",
    label: "Ad",
    width: "1fr",
    render: (row: Student) => row.name,
  },
];

type Props = Partial<ListDetailProps<Student>>;

/** A screen that keeps its selection, as a program does. */
const Screen = (props: Props): ReactElement => {
  const [selected, setSelected] = useState<string | number | null>(
    props.selectedKey ?? null
  );
  return (
    <ListDetail<Student>
      title="Öğrenciler"
      columns={COLUMNS}
      rows={STUDENTS}
      rowKey={(row) => row.id}
      renderDetail={(row) => <p>Ayrıntı: {row.name}</p>}
      {...props}
      selectedKey={selected}
      onSelect={(row) => {
        props.onSelect?.(row);
        setSelected(row.id);
      }}
    />
  );
};

const grid = (): HTMLElement => screen.getByRole("grid");
const detail = (): HTMLElement =>
  screen.getByRole("region", { name: "Ayrıntı" });

describe("ListDetail", () => {
  test("should show the record under the cursor beside the list", async () => {
    const onSelect = vi.fn();
    renderPattern(
      <Screen
        onSelect={onSelect}
        detailTitle={(row) => `Öğrenci ${row.name}`}
      />
    );
    // The cursor starts on the first row and the detail follows it.
    expect(onSelect).toHaveBeenLastCalledWith(STUDENTS[0]);
    expect(grid().getAttribute("aria-label")).toBe("Öğrenciler");
    expect(detail().querySelector("h2")?.textContent).toBe("Öğrenci Ayşe");
    expect(screen.getByText("Ayrıntı: Ayşe").textContent).toBe("Ayrıntı: Ayşe");
    fireEvent.keyDown(grid(), { key: "ArrowDown" });
    expect(onSelect).toHaveBeenLastCalledWith(STUDENTS[1]);
    expect(screen.getByText("Ayrıntı: Mehmet").textContent).toBe(
      "Ayrıntı: Mehmet"
    );
    expect(await violationsInBothThemes()).toEqual([]);
  });

  test("should go into the detail on Enter and back to the list on Escape", () => {
    renderPattern(<Screen />);
    grid().focus();
    fireEvent.keyDown(grid(), { key: "ArrowDown" });
    fireEvent.keyDown(grid(), { key: "Enter" });
    expect(document.activeElement).toBe(detail());
    fireEvent.keyDown(detail(), { key: "Tab" });
    expect(document.activeElement).toBe(detail());
    fireEvent.keyDown(detail(), { key: "Escape" });
    expect(document.activeElement).toBe(grid());
  });

  test("should leave Escape to a field in the detail that took it", () => {
    renderPattern(
      <Screen
        renderDetail={() => (
          <input
            aria-label="Not"
            onKeyDown={(event) => {
              if (event.key === "Escape") event.preventDefault();
            }}
          />
        )}
      />
    );
    const field = screen.getByRole("textbox", { name: "Not" });
    field.focus();
    fireEvent.keyDown(field, { key: "Escape" });
    expect(document.activeElement).toBe(field);
  });

  test("should open a double-clicked row", () => {
    const onSelect = vi.fn();
    renderPattern(<Screen followCursor={false} onSelect={onSelect} />);
    // Without `followCursor` the cursor alone opens nothing.
    expect(onSelect).not.toHaveBeenCalled();
    expect(detail().textContent).toBe(
      "Ayrıntısını görmek için listeden bir kayıt seçin."
    );
    fireEvent.keyDown(grid(), { key: "ArrowDown" });
    expect(onSelect).not.toHaveBeenCalled();
    fireEvent.doubleClick(screen.getByText("Zeynep"));
    expect(onSelect).toHaveBeenCalledWith(STUDENTS[2]);
    expect(detail().querySelector("h2")?.textContent).toBe("Ayrıntı");
    expect(screen.getByText("Ayrıntı: Zeynep").textContent).toBe(
      "Ayrıntı: Zeynep"
    );
  });

  test("should say nothing is chosen for a key that is not in the list", () => {
    renderPattern(<Screen selectedKey="yok" followCursor={false} />);
    expect(detail().textContent).toBe(
      "Ayrıntısını görmek için listeden bir kayıt seçin."
    );
  });

  test("should draw a record being written in place of the selection", () => {
    renderPattern(
      <Screen
        pending={{ title: "Yeni öğrenci", content: <p>form</p> }}
        followCursor={false}
      />
    );
    expect(detail().querySelector("h2")?.textContent).toBe("Yeni öğrenci");
    expect(screen.getByText("form").textContent).toBe("form");
  });

  test("should start a new record from 'Yeni' and Ctrl+N", () => {
    const onCreate = vi.fn();
    renderPattern(
      <Screen
        onCreate={onCreate}
        actions={<button type="button">Dışa aktar</button>}
      />
    );
    expect(screen.getByRole("button", { name: "Dışa aktar" }).tagName).toBe(
      "BUTTON"
    );
    fireEvent.click(screen.getByRole("button", { name: "Yeni" }));
    expect(onCreate).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(grid(), { key: "n", ctrlKey: true });
    expect(onCreate).toHaveBeenCalledTimes(2);
  });

  test("should name its button and its list as told", () => {
    renderPattern(
      <Screen
        title={<span>Öğrenciler</span>}
        label="Öğrenci listesi"
        onCreate={() => undefined}
        createLabel="Yeni öğrenci"
        subtitle="Bu dönem"
        toolbar={<span>süzgeç</span>}
      />
    );
    expect(grid().getAttribute("aria-label")).toBe("Öğrenci listesi");
    expect(
      screen.getByRole("button", { name: "Yeni öğrenci" }).textContent
    ).toBe("Yeni öğrenci");
    expect(screen.getByText("Bu dönem").textContent).toBe("Bu dönem");
    // TASARIM §6: the filters and the rows are one card; nothing of the list on the page's ground.
    const card = screen
      .getByText("süzgeç")
      .closest(".hd-card--table.hd-card--fill");
    expect(card?.contains(grid())).toBe(true);
  });

  test("should name a list with a drawn title 'Ayrıntı' and draw only its own actions", () => {
    renderPattern(
      <Screen
        title={<span>Öğrenciler</span>}
        actions={<button type="button">Yazdır</button>}
      />
    );
    expect(grid().getAttribute("aria-label")).toBe("Ayrıntı");
    expect(screen.queryByRole("button", { name: "Yeni" })).toBeNull();
    // Without "Yeni", Ctrl+N is not taken.
    const event = new KeyboardEvent("keydown", {
      key: "n",
      ctrlKey: true,
      bubbles: true,
      cancelable: true,
    });
    grid().dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
  });

  test("should draw no actions without any", () => {
    const { container } = renderPattern(<Screen />);
    expect(container.querySelector(".hd-page__actions")).toBeNull();
  });

  test("should keep the list's own states", async () => {
    const { rerender } = renderPattern(<Screen isLoading rows={[]} />);
    expect(grid().getAttribute("aria-busy")).toBe("true");
    expect(await violationsInBothThemes()).toEqual([]);
    const onRetry = vi.fn();
    rerender(<Screen error="Bağlantı koptu" onRetry={onRetry} rows={[]} />);
    fireEvent.click(screen.getByRole("button", { name: "Yeniden dene" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(await violationsInBothThemes()).toEqual([]);
    rerender(<Screen rows={[]} empty={{ title: "Öğrenci yok" }} />);
    expect(screen.getByText("Öğrenci yok").textContent).toBe("Öğrenci yok");
    expect(await violationsInBothThemes()).toEqual([]);
  });
});

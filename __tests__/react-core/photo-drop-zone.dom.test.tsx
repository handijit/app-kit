import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { useState } from "react";
import { describe, expect, test, vi } from "vitest";

import {
  AppKitProvider,
  PHOTO_TAGS,
  PhotoDropZone,
} from "@handijitcom/app-kit/react";
import type { PhotoItem } from "@handijitcom/app-kit/react";

const photo = (name: string): File =>
  new File([new Uint8Array([1, 2, 3])], name, { type: "image/jpeg" });

const Harness = ({ seen }: { seen: (photos: PhotoItem[]) => void }) => {
  const [photos, setPhotos] = useState<PhotoItem[]>([]);
  return (
    <AppKitProvider>
      <PhotoDropZone
        photos={photos}
        onChange={(next) => {
          seen(next);
          setPhotos(next);
        }}
      />
    </AppKitProvider>
  );
};

describe("PhotoDropZone (6.0, S5)", () => {
  test("takes several photos in one drop, draws thumbnails, tags and removes them", async () => {
    const seen = vi.fn();
    render(<Harness seen={seen} />);
    const input = screen.getByLabelText(/Fotoğraflar/);
    fireEvent.change(input, {
      target: { files: [photo("on.jpg"), photo("hasar.jpg")] },
    });
    const thumbs = await screen.findAllByRole("img");
    expect(thumbs.map((image) => image.getAttribute("alt"))).toEqual([
      "on.jpg",
      "hasar.jpg",
    ]);
    expect(thumbs[0]?.getAttribute("src")).toMatch(/^data:image\/jpeg;base64,/);

    const group = screen.getByRole("radiogroup", {
      name: "hasar.jpg — Etiket",
    });
    expect(
      within(group)
        .getAllByRole("radio")
        .map((chip) => chip.textContent)
    ).toEqual(PHOTO_TAGS.map((tag) => tag.label));
    fireEvent.click(within(group).getByRole("radio", { name: "Hasar" }));
    await waitFor(() =>
      expect(seen.mock.lastCall?.[0][1]).toMatchObject({
        name: "hasar.jpg",
        tag: "damage",
      })
    );
    fireEvent.click(within(group).getByRole("radio", { name: "Hasar" }));
    await waitFor(() => expect(seen.mock.lastCall?.[0][1].tag).toBeUndefined());

    fireEvent.click(screen.getByRole("button", { name: "on.jpg — Kaldır" }));
    await waitFor(() =>
      expect(
        seen.mock.lastCall?.[0].map((item: PhotoItem) => item.name)
      ).toEqual(["hasar.jpg"])
    );
  });

  test("no tag is required: a photo without a tag is a photo", async () => {
    const seen = vi.fn();
    render(<Harness seen={seen} />);
    fireEvent.change(screen.getByLabelText(/Fotoğraflar/), {
      target: { files: [photo("arka.jpg")] },
    });
    await waitFor(() => expect(seen).toHaveBeenCalled());
    expect(seen.mock.lastCall?.[0][0].tag).toBeUndefined();
  });

  test("a photo that cannot be read says so; the others are added; tags can be left out", async () => {
    const seen = vi.fn();
    const original = FileReader.prototype.readAsDataURL;
    FileReader.prototype.readAsDataURL = function (
      this: FileReader,
      blob: Blob
    ) {
      if ((blob as File).name === "bozuk.jpg") {
        this.onerror?.(new ProgressEvent("error") as never);
        return;
      }
      original.call(this, blob);
    };
    try {
      render(
        <AppKitProvider>
          <PhotoDropZone
            photos={[]}
            onChange={seen}
            label="Araç fotoğrafları"
            tags={false}
            isDisabled={false}
            testId="photos"
          />
        </AppKitProvider>
      );
      fireEvent.change(screen.getByLabelText(/Araç fotoğrafları/), {
        target: { files: [photo("bozuk.jpg"), photo("iyi.jpg")] },
      });
      expect(await screen.findByText(/Fotoğraf okunamadı/)).toBeTruthy();
      expect(
        seen.mock.lastCall?.[0].map((item: PhotoItem) => item.name)
      ).toEqual(["iyi.jpg"]);
      expect(screen.getByTestId("photos")).toBeTruthy();
      expect(screen.queryByRole("radiogroup")).toBeNull();
    } finally {
      FileReader.prototype.readAsDataURL = original;
    }
  });

  test("only unreadable photos add nothing", async () => {
    const seen = vi.fn();
    const original = FileReader.prototype.readAsDataURL;
    FileReader.prototype.readAsDataURL = function (this: FileReader) {
      this.onerror?.(new ProgressEvent("error") as never);
    };
    try {
      render(
        <AppKitProvider>
          <PhotoDropZone
            photos={[
              {
                id: "x",
                name: "eski.jpg",
                size: 1,
                dataUrl: "data:image/jpeg;base64,AA==",
                tag: "front",
              },
            ]}
            onChange={seen}
          />
        </AppKitProvider>
      );
      fireEvent.change(screen.getByLabelText(/Fotoğraflar/), {
        target: { files: [photo("bozuk.jpg")] },
      });
      expect(await screen.findByText(/Fotoğraf okunamadı/)).toBeTruthy();
      expect(seen).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole("radio", { name: "Arka" }));
      expect(seen.mock.lastCall?.[0][0].tag).toBe("back");
    } finally {
      FileReader.prototype.readAsDataURL = original;
    }
  });
});

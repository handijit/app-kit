import { FileUpload } from "@handijitcom/ui";
import type { UploadFile, UploadTag } from "@handijitcom/ui";
import { useLayoutEffect, useRef, useState } from "react";
import type { ReactElement } from "react";

import { useAppKit } from "../provider/app-kit-provider";

/** One photo of the zone: the picture as a `data:` URL, ready to save, and its optional tag. */
type PhotoItem = {
  readonly id: string;
  readonly name: string;
  /** Bytes. */
  readonly size: number;
  /** `data:image/…;base64,…`: the thumbnail and the bytes to save. */
  readonly dataUrl: string;
  /** One of the zone's tags (`PHOTO_TAGS` by default); absent, no tag. */
  readonly tag?: string;
};

/**
 * The tags a photo may carry (owner, 18 Dec 2026, S5): Ön, Arka, Sol, Sağ, İç, Hasar. Optional; no
 * angle is required.
 */
const PHOTO_TAGS: readonly UploadTag[] = [
  { value: "front", label: "Ön" },
  { value: "back", label: "Arka" },
  { value: "left", label: "Sol" },
  { value: "right", label: "Sağ" },
  { value: "inside", label: "İç" },
  { value: "damage", label: "Hasar" },
];

/** Pictures a window can draw as a thumbnail. */
const PHOTO_TYPES = "image/jpeg,image/png,image/webp";
const DEFAULT_MAX_BYTES = 15 * 1024 * 1024;

type PhotoDropZoneProps = {
  /** The photos so far, in order. */
  photos: readonly PhotoItem[];
  /** The new list: photos added (several at once), removed or tagged. */
  onChange: (photos: PhotoItem[]) => void;
  /** The zone's name (default "Fotoğraflar"). */
  label?: string;
  /** The tags of a thumbnail (default `PHOTO_TAGS`); `false` draws none. */
  tags?: readonly UploadTag[] | false;
  /** The largest photo in bytes (default 15 MB). */
  maxSize?: number;
  isDisabled?: boolean;
  testId?: string;
};

const readAsDataUrl = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    // `readAsDataURL` always ends in a string or an error.
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("unreadable"));
    reader.readAsDataURL(file);
  });

let sequence = 0;
const nextId = (): string => {
  sequence += 1;
  return `photo-${String(Date.now())}-${String(sequence)}`;
};

/**
 * One drag-and-drop zone for photos (6.0, owner, 18 Dec 2026, S5): several photos at once, by drop
 * or by the system's picker, drawn as thumbnails; each may carry one optional tag chip (Ön, Arka,
 * Sol, Sağ, İç, Hasar) and can be removed. Built on ui's `FileUpload`; the photos come back as
 * `data:` URLs for the program to save (its attachments).
 */
const PhotoDropZone = ({
  photos,
  onChange,
  label,
  tags = PHOTO_TAGS,
  maxSize = DEFAULT_MAX_BYTES,
  isDisabled = false,
  testId,
}: PhotoDropZoneProps): ReactElement => {
  const { labels } = useAppKit();
  const words = labels.photos;
  const [problem, setProblem] = useState<string | undefined>(undefined);
  // The latest list: photos read one after another are added to what is there by then.
  const latest = useRef(photos);
  useLayoutEffect(() => {
    latest.current = photos;
  });

  const add = (files: File[]): void => {
    setProblem(undefined);
    void Promise.all(
      files.map(async (file) => {
        try {
          return {
            id: nextId(),
            name: file.name,
            size: file.size,
            dataUrl: await readAsDataUrl(file),
          } satisfies PhotoItem;
        } catch {
          return null;
        }
      })
    ).then((read) => {
      const added = read.filter((item): item is PhotoItem => item !== null);
      if (added.length < read.length) setProblem(words.unreadable);
      if (added.length > 0) onChange([...latest.current, ...added]);
    });
  };

  const files: UploadFile[] = photos.map((photo) => ({
    id: photo.id,
    name: photo.name,
    size: photo.size,
    previewUrl: photo.dataUrl,
    ...(photo.tag === undefined ? {} : { tag: photo.tag }),
  }));

  return (
    <FileUpload
      files={files}
      onSelect={add}
      onRemove={(id) => onChange(photos.filter((photo) => photo.id !== id))}
      label={label ?? words.label}
      hint={words.hint}
      accept={PHOTO_TYPES}
      isMultiple
      maxSize={maxSize}
      removeLabel={words.remove}
      dropLabel={words.drop}
      sizeErrorText={words.tooLarge}
      isDisabled={isDisabled}
      {...(problem === undefined ? {} : { error: problem })}
      {...(tags === false
        ? {}
        : {
            tags,
            tagLabel: words.tag,
            onTagChange: (id: string, tag: string | undefined) =>
              onChange(
                photos.map((photo) =>
                  photo.id !== id
                    ? photo
                    : {
                        id: photo.id,
                        name: photo.name,
                        size: photo.size,
                        dataUrl: photo.dataUrl,
                        ...(tag === undefined ? {} : { tag }),
                      }
                )
              ),
          })}
      {...(testId === undefined ? {} : { testId })}
    />
  );
};

export type { PhotoDropZoneProps, PhotoItem };
export { PHOTO_TAGS, PhotoDropZone };

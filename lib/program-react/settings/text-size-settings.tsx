import { TEXT_SIZES } from "@handijitcom/app-kit";
import type { TextSize } from "@handijitcom/app-kit";
import { SettingsGroup, SettingsRow } from "@handijitcom/app-kit/react";
import { SegmentedControl, toast } from "@handijitcom/ui";
import { useRef, useState } from "react";
import type { ReactElement } from "react";

import { useProgramClient } from "../program-context";
import { sayError } from "../say-error";
import { useLoad } from "../use-load";
import { keepInPlace } from "./keep-in-place";

const TEXT_SIZE_TEXTS = Object.freeze({
  row: "Yazı boyutu",
  hint: "Bütün ekran birlikte büyür ya da küçülür. Yazdırdığınız belgeler değişmez.",
  failed: "Yazı boyutu değiştirilemedi. Yeniden deneyin.",
});

const TEXT_SIZE_NAMES: Readonly<Record<TextSize, string>> = Object.freeze({
  small: "Küçük",
  normal: "Normal",
  large: "Büyük",
  "extra-large": "Çok büyük",
});

/** Ayarlar › Görünüm (8.16): how large the whole screen is; the choice applies at once and stays. */
const TextSizeSettings = (): ReactElement => {
  const client = useProgramClient();
  const kept = useLoad(() => client.textSize.get(), []);
  const row = useRef<HTMLDivElement>(null);
  const [chosen, setChosen] = useState<TextSize | null>(null);
  const choose = async (size: TextSize): Promise<void> => {
    const before = chosen;
    setChosen(size);
    keepInPlace(row.current as HTMLDivElement);
    try {
      await client.textSize.set(size);
    } catch (error) {
      setChosen(before);
      toast.error(sayError(error, TEXT_SIZE_TEXTS.failed));
    }
  };
  return (
    <SettingsGroup>
      <SettingsRow label={TEXT_SIZE_TEXTS.row} hint={TEXT_SIZE_TEXTS.hint}>
        <div ref={row}>
          <SegmentedControl<TextSize>
            label={TEXT_SIZE_TEXTS.row}
            options={TEXT_SIZES.map((size) => ({
              value: size,
              label: TEXT_SIZE_NAMES[size],
            }))}
            value={chosen ?? kept.data ?? "normal"}
            isDisabled={kept.data === null}
            onChange={(size) => void choose(size)}
          />
        </div>
      </SettingsRow>
    </SettingsGroup>
  );
};

export { TEXT_SIZE_TEXTS, TextSizeSettings };

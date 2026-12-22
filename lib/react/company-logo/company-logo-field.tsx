import { Alert, UISize, UIVariant } from "@handijitcom/ui";
import { useId, useRef, useState } from "react";
import type { ChangeEvent, ReactElement } from "react";

import { useAppKit } from "../provider/app-kit-provider";
import { WriteButton } from "../read-only/write-button";
import { prepareLogo } from "./prepare-logo";

type CompanyLogoFieldProps = {
  /** The kept logo as a `data:` URL, or null. */
  value: string | null;
  /** Keeps the new logo (`data:` URL) or removes it (null); a failure is shown under the field. */
  onChange: (logo: string | null) => void | Promise<void>;
  testId?: string;
};

/**
 * Ayarlar › Firma's "Logo" (4.4, ORTAK §15): PNG, JPG or SVG, its preview,
 * Değiştir and Kaldır. The file is made ready before it is kept (`prepareLogo`: white margins
 * trimmed, transparency kept, an SVG's view box set). The logo is shown on printouts only; this
 * preview is the one place a program's screen shows it.
 */
const CompanyLogoField = ({
  value,
  onChange,
  testId,
}: CompanyLogoFieldProps): ReactElement => {
  const words = useAppKit().labels.templates.logo;
  const inputRef = useRef<HTMLInputElement>(null);
  const labelId = useId();
  const [isWorking, setWorking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const keep = async (logo: string | null): Promise<void> => {
    setWorking(true);
    setProblem(null);
    try {
      await onChange(logo);
    } catch {
      setProblem(words.failed);
    } finally {
      setWorking(false);
    }
  };
  const choose = async (
    event: ChangeEvent<HTMLInputElement>
  ): Promise<void> => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file === undefined) return;
    let logo: string;
    try {
      logo = await prepareLogo(file);
    } catch {
      setProblem(words.notImage);
      return;
    }
    await keep(logo);
  };
  return (
    <div className="hd-logo-field" data-testid={testId}>
      {/* 4.5.1: the label with its line or preview, then the buttons one rhythm below. */}
      <span className="hd-logo-field__head">
        <span id={labelId} className="hd-logo-field__label">
          {words.label}
        </span>
        {value === null ? (
          <p className="hd-logo-field__hint">{words.hint}</p>
        ) : (
          <span className="hd-logo-field__preview">
            <img src={value} alt={words.preview} />
          </span>
        )}
      </span>
      <span className="hd-logo-field__actions">
        <WriteButton
          type="button"
          variant={UIVariant.SECONDARY}
          size={UISize.MEDIUM}
          isLoading={isWorking}
          onClick={() => inputRef.current?.click()}
          data-qa-native=""
        >
          {value === null ? words.upload : words.change}
        </WriteButton>
        {value !== null && (
          <WriteButton
            type="button"
            variant={UIVariant.SECONDARY}
            size={UISize.MEDIUM}
            disabled={isWorking}
            disabledReason={words.working}
            onClick={() => void keep(null)}
          >
            {words.remove}
          </WriteButton>
        )}
      </span>
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/svg+xml,.svg"
        className="hd-visually-hidden"
        aria-labelledby={labelId}
        tabIndex={-1}
        onChange={(event) => void choose(event)}
      />
      {problem !== null && <Alert tone="danger">{problem}</Alert>}
    </div>
  );
};

export type { CompanyLogoFieldProps };
export { CompanyLogoField };

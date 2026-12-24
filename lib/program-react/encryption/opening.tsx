import { useEffect, useState } from "react";
import type { ReactElement, ReactNode } from "react";

import type { EncryptionTexts } from "./encryption-context";

/** Work shorter than this shows no waiting state (TASARIM section 3). */
const QUIET_MS = 300;

/** From here on the user wonders whether the program hangs. */
const LONG_MS = 2000;

/** What is said while an encrypted program's records open: at once, or while its code is tried. */
const Opening = ({
  texts,
  children,
}: {
  texts: EncryptionTexts;
  /** Drawn under the sentence. */
  children?: ReactNode;
}): ReactElement | null => {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const timers = [QUIET_MS, LONG_MS].map((delay, index) =>
      setTimeout(() => setStep(index + 1), delay)
    );
    return () => timers.forEach(clearTimeout);
  }, []);
  if (step === 0) return null;
  return (
    <>
      <div role="status">
        <p className="hd-app-key__text">{texts.opening}</p>
        {step === 2 && <p className="hd-app-key__note">{texts.openingLong}</p>}
      </div>
      {children}
    </>
  );
};

export { Opening };

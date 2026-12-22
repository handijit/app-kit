import { Button, UISize, UIVariant } from "@handijitcom/ui";
import type { ReactElement, ReactNode } from "react";

import { useAppKit } from "../provider/app-kit-provider";
import { Wizard } from "../patterns/wizard/wizard";
import type { WizardStep } from "../patterns/wizard/wizard";

type FirstRunProps = {
  /** The program's name. */
  programName: string;
  /**
   * The program's logo beside the welcome (its tile, `@handijitcom/program-identity`'s
   * `ProgramLogo`), as the shell's sidebar shows it; decorative, the title names the program.
   */
  logo?: ReactNode;
  /** The first start's steps: the company's name and tax number, sample data, the backup folder. */
  steps: readonly WizardStep[];
  /** Saves what the steps gathered; the program opens. */
  onFinish: () => void | Promise<void>;
  /** "Şimdilik geç": the program opens with its defaults; the steps stay in Settings. */
  onSkip?: () => void;
  stepIndex?: number;
  onStepChange?: (index: number) => void;
  /** Something was typed: the window's close asks first (`Wizard`'s own). */
  isDirty?: boolean;
};

/**
 * The first start of a program: a welcome, a few steps (`Wizard`) and a way past them. Every
 * step's setting can be changed later in Settings; the program decides which steps there are.
 */
const FirstRun = ({
  programName,
  logo,
  steps,
  onFinish,
  onSkip,
  stepIndex,
  onStepChange,
  isDirty,
}: FirstRunProps): ReactElement => {
  const { labels } = useAppKit();
  const words = labels.firstRun;
  return (
    <main className="hd-first-run">
      <header className="hd-first-run__header">
        <div className="hd-first-run__brand">
          {logo !== undefined && (
            <span className="hd-first-run__logo" aria-hidden="true">
              {logo}
            </span>
          )}
          <h1 className="hd-first-run__title">{words.welcome(programName)}</h1>
        </div>
        <p className="hd-first-run__description">{words.description}</p>
        {onSkip !== undefined && (
          <Button
            type="button"
            variant={UIVariant.GHOST}
            size={UISize.SMALL}
            className="hd-first-run__skip"
            onClick={onSkip}
          >
            {words.skip}
          </Button>
        )}
      </header>
      <Wizard
        title={words.welcome(programName)}
        steps={steps}
        stepIndex={stepIndex}
        onStepChange={onStepChange}
        onFinish={onFinish}
        isDirty={isDirty}
      />
    </main>
  );
};

export type { FirstRunProps };
export { FirstRun };

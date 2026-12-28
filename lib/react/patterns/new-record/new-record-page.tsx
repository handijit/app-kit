import { Disclosure } from "@handijitcom/ui";
import { useState } from "react";
import type { ReactElement, ReactNode } from "react";

import type { AcceptedAnswers } from "../../accept/use-accept-question";
import { useAppKit } from "../../provider/app-kit-provider";
import { Wizard } from "../wizard/wizard";
import type { WizardProps } from "../wizard/wizard";

type NewRecordPageProps = Pick<
  WizardProps,
  | "error"
  | "hasQuestions"
  | "isDirty"
  | "isLoading"
  | "isWrite"
  | "onCancel"
  | "onRetry"
  | "reads"
  | "testId"
  | "title"
> & {
  /** The fields the job cannot do without, and whatever the law asks for. */
  children: ReactNode;
  /** Prefilled or seldom asked fields: a closed section under the others. */
  more?: ReactNode;
  /** The closed section's name. Default "Diğer bilgiler". */
  moreLabel?: string;
  /** A field in the closed section has a problem: the section stands open, so it can be seen. */
  hasMoreProblem?: boolean;
  /** The result, always in sight at the foot ("Toplam 18.000,00 TL"). */
  summary?: ReactNode;
  /** Null to save, or the sentence that says what is missing. */
  validate?: () => string | null | Promise<string | null>;
  /** Says what the press does ("Satışı tamamla ve yazdır"). */
  saveLabel: string;
  /**
   * A rejection's sentence is shown and the page stays. With `hasQuestions` it is given the
   * questions answered with yes, to spread over what it sends.
   */
  onSave: (yes: AcceptedAnswers) => void | Promise<void>;
};

/**
 * The `yeni-kayit` pattern (TASARIM §3): a new record on one screen. No steps and no summary step:
 * the needed fields, the rest prefilled in a closed section, the result at the foot beside the one
 * button. Keys, the leave question, the read-only lock and refusals are the `Wizard`'s.
 */
const NewRecordPage = ({
  children,
  more,
  moreLabel,
  hasMoreProblem = false,
  summary,
  validate,
  saveLabel,
  onSave,
  ...page
}: NewRecordPageProps): ReactElement => {
  const words = useAppKit().labels.wizard;
  const [isMoreOpen, setMoreOpen] = useState(false);
  return (
    <Wizard
      {...page}
      finishLabel={saveLabel}
      onFinish={onSave}
      footerNote={summary}
      steps={[
        {
          id: "record",
          label: page.title,
          validate,
          render: () => (
            <>
              {children}
              {more !== undefined && (
                <div className="hd-new-record__more">
                  <Disclosure
                    variant="plain"
                    summary={moreLabel ?? words.more}
                    isOpen={isMoreOpen || hasMoreProblem}
                    onOpenChange={setMoreOpen}
                  >
                    {more}
                  </Disclosure>
                </div>
              )}
            </>
          ),
        },
      ]}
    />
  );
};

export type { NewRecordPageProps };
export { NewRecordPage };

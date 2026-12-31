import { Button, Modal, UISize, UIVariant } from "@handijitcom/ui";
import { useState } from "react";
import type { ReactElement } from "react";
import { ExclamationTriangleFill } from "react-bootstrap-icons";

import { useAppKit } from "../provider/app-kit-provider";

type UnsavedQuestionProps = {
  isOpen?: boolean;
  /** A tab is to be closed: the buttons say "kapat". */
  isClosing?: boolean;
  onStay: () => void;
  onLeave: () => void;
  /** Saves and then leaves; left out by a screen that gives no save. */
  onSave?: (() => void) | undefined;
};

/**
 * "Yazdıklarınız kaydedilmedi": the one question before a screen's changes are dropped. The main
 * button, which Enter presses, never drops them: it saves and goes on, or stays when the screen
 * gives no save.
 */
const UnsavedQuestion = ({
  isOpen = true,
  isClosing = false,
  onStay,
  onLeave,
  onSave,
}: UnsavedQuestionProps): ReactElement => {
  const words = useAppKit().labels.unsavedWork;
  // What was asked stays on the dialog while it fades out: by then its screen has no question left.
  const canSave = onSave !== undefined;
  const [asked, setAsked] = useState({ isClosing, canSave });
  if (isOpen && (asked.isClosing !== isClosing || asked.canSave !== canSave))
    setAsked({ isClosing, canSave });
  const stay = (
    <Button
      type="button"
      size={UISize.MEDIUM}
      variant={asked.canSave ? UIVariant.SECONDARY : UIVariant.PRIMARY}
      data-ui-autofocus={asked.canSave ? undefined : ""}
      onClick={onStay}
    >
      {words.cancel}
    </Button>
  );
  const leave = (
    <Button
      type="button"
      size={UISize.MEDIUM}
      variant={UIVariant.SECONDARY}
      onClick={onLeave}
    >
      {asked.isClosing ? words.confirmClose : words.confirm}
    </Button>
  );
  return (
    <Modal
      isOpen={isOpen}
      onClose={onStay}
      title={words.title}
      description={asked.isClosing ? words.descriptionClose : words.description}
      icon={<ExclamationTriangleFill aria-hidden />}
      tone="warning"
      size="compact"
      footer={
        !asked.canSave ? (
          <>
            {leave}
            {stay}
          </>
        ) : (
          <>
            {stay}
            {leave}
            <Button
              type="button"
              size={UISize.MEDIUM}
              variant={UIVariant.PRIMARY}
              data-ui-autofocus=""
              onClick={onSave}
            >
              {asked.isClosing ? words.saveClose : words.save}
            </Button>
          </>
        )
      }
    />
  );
};

export { UnsavedQuestion };

import { Button, Modal, UISize, UIVariant } from "@handijitcom/ui";
import type { ReactElement } from "react";
import { ExclamationTriangleFill } from "react-bootstrap-icons";

import { useAppKit } from "../provider/app-kit-provider";

type UnsavedQuestionProps = {
  isOpen?: boolean;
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
  onStay,
  onLeave,
  onSave,
}: UnsavedQuestionProps): ReactElement => {
  const words = useAppKit().labels.unsavedWork;
  const stay = (
    <Button
      type="button"
      size={UISize.MEDIUM}
      variant={onSave === undefined ? UIVariant.PRIMARY : UIVariant.SECONDARY}
      data-ui-autofocus={onSave === undefined ? "" : undefined}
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
      {words.confirm}
    </Button>
  );
  return (
    <Modal
      isOpen={isOpen}
      onClose={onStay}
      title={words.title}
      description={words.description}
      icon={<ExclamationTriangleFill aria-hidden />}
      tone="warning"
      size="compact"
      footer={
        onSave === undefined ? (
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
              {words.save}
            </Button>
          </>
        )
      }
    />
  );
};

export { UnsavedQuestion };

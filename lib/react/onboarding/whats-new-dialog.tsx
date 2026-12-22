import { Button, Modal, UISize, UIVariant } from "@handijitcom/ui";
import type { ReactElement } from "react";

import { useAppKit } from "../provider/app-kit-provider";

type WhatsNewProps = {
  isOpen: boolean;
  /** Closes it; the program stores the version as seen. */
  onClose: () => void;
  /** 3–5 sentences in the user's words; no version number, no technical detail (TASARIM §11). */
  items: readonly string[];
  testId?: string;
};

/** "Yenilikler": once, on the first start after an update (`shouldShowWhatsNew`). */
const WhatsNew = ({
  isOpen,
  onClose,
  items,
  testId,
}: WhatsNewProps): ReactElement => {
  const { labels } = useAppKit();
  const words = labels.templates.whatsNew;
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={words.title}
      closeLabel={words.close}
      size="compact"
      testId={testId}
      footer={
        <Button
          type="button"
          variant={UIVariant.PRIMARY}
          size={UISize.MEDIUM}
          onClick={onClose}
        >
          {words.close}
        </Button>
      }
    >
      <ul className="hd-whats-new">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </Modal>
  );
};

export type { WhatsNewProps };
export { WhatsNew };

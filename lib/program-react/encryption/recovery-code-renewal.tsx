import type { ProgramClient } from "@handijitcom/app-kit";
import { Alert, Button, Modal, UISize, UIVariant } from "@handijitcom/ui";
import { useId, useState } from "react";
import type { ReactElement } from "react";

import type { EncryptionInfo } from "./encryption-context";
import { RecoveryCodeSteps } from "./recovery-code-steps";

/**
 * Ayarlar > Yedekleme's renewal of the recovery code (7.5): the old code counts until the new
 * one is typed from its paper; closing the dialog before leaves everything as it was.
 */
const RecoveryCodeRenewal = ({
  client,
  encryption,
}: {
  client: ProgramClient;
  encryption: EncryptionInfo;
}): ReactElement => {
  const { texts, programName } = encryption;
  const title = useId();
  const [code, setCode] = useState<string | null>(null);
  const [step, setStep] = useState<"show" | "check">("show");
  const [isWorking, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isDone, setDone] = useState(false);
  const renew = async (): Promise<void> => {
    setWorking(true);
    setError(null);
    setDone(false);
    const { recoveryCode } = await client.encryption
      .renewCode()
      .catch(() => ({ recoveryCode: null }));
    if (recoveryCode === null) setError(texts.renewFailed);
    setStep("show");
    setCode(recoveryCode);
    setWorking(false);
  };
  return (
    <section className="hd-app-backup__key" aria-labelledby={title}>
      <h3 id={title} className="hd-app-backup__title">
        {texts.renewTitle}
      </h3>
      <p className="hd-app-key__text">{texts.renewLead}</p>
      {error !== null && <Alert tone="danger">{error}</Alert>}
      {isDone && <Alert tone="success">{texts.renewed}</Alert>}
      <div className="hd-app-backup__actions">
        <Button
          type="button"
          variant={UIVariant.SECONDARY}
          size={UISize.MEDIUM}
          isLoading={isWorking}
          onClick={() => void renew()}
        >
          {texts.renew}
        </Button>
      </div>
      <Modal
        isOpen={code !== null}
        size="compact"
        title={step === "show" ? texts.codeTitle : texts.checkTitle}
        isBackdropDismissable={false}
        onClose={() => {
          setCode(null);
          void client.encryption.cancelRenewal().catch(() => undefined);
        }}
      >
        {code !== null && (
          <RecoveryCodeSteps
            client={client}
            programName={programName}
            recoveryCode={code}
            texts={texts}
            onStep={setStep}
            onDone={() => {
              setCode(null);
              setDone(true);
            }}
          />
        )}
      </Modal>
    </section>
  );
};

export { RecoveryCodeRenewal };

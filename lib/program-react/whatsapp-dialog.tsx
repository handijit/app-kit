import { WHATSAPP_TEXT_MAX, whatsAppNumber } from "@handijitcom/app-kit";
import { WriteButton } from "@handijitcom/app-kit/react";
import {
  ChipGroup,
  Field,
  FormDialog,
  FormGrid,
  FormGridItem,
  formatPhone,
  ReadOnlyValue,
  Textarea,
  toast,
  UISize,
  UIVariant,
} from "@handijitcom/ui";
import { useState } from "react";
import type { ReactElement } from "react";

import { useProgramClient } from "./program-context";

/** A ready text the user may send: its name ("Aracınız hazır") and its words, filled in. */
type WhatsAppText = {
  readonly id: string;
  readonly label: string;
  readonly text: string;
};

/**
 * What was handed on: the text chosen and its words as the user left them. The id is empty when there
 * was no ready text and the user wrote the message.
 */
type WhatsAppSent = { readonly id: string; readonly text: string };

type WhatsAppDialogProps = {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  /** The dialog's title; default "WhatsApp mesajı · <name>". */
  readonly title?: string;
  /** The person written to: the name and the phone as it is kept (null: none on the card). */
  readonly recipient: { readonly name: string; readonly phone: string | null };
  /** The ready texts that fit; a choice is drawn for two or more, and without one the user writes. */
  readonly texts: readonly WhatsAppText[];
  /** The text chosen first; default the first. */
  readonly initialTextId?: string;
  /** WhatsApp opened with the text (a reminder's row marked invited, …). */
  readonly onOpened?: (sent: WhatsAppSent) => void | Promise<void>;
  /** The text copied for the user's own messaging. */
  readonly onCopied?: (sent: WhatsAppSent) => void | Promise<void>;
  readonly testId?: string;
};

/** The sentences of the dialog. */
const WHATSAPP_DIALOG_TEXTS = Object.freeze({
  title: (name: string) => `WhatsApp mesajı · ${name}`,
  description:
    "Program mesaj göndermez: WhatsApp bu metinle açılır, Gönder'e siz basarsınız.",
  choice: "Metin",
  phone: "Cep telefonu",
  noPhone: "Kayıtlı cep telefonu yok",
  message: "Mesaj",
  copy: "Metni kopyala",
  open: "WhatsApp'ı aç",
  noMobile:
    "Kişinin kayıtlı cep telefonu yok; metni kopyalayıp kendiniz gönderin.",
  empty: "Mesajı yazın.",
  tooLong: `Mesaj en çok ${WHATSAPP_TEXT_MAX.toLocaleString("tr-TR")} karakter olabilir.`,
  opened: "WhatsApp açıldı; mesajı okuyup Gönder'e basın.",
  openedWeb: "WhatsApp tarayıcıda açıldı; mesajı okuyup Gönder'e basın.",
  failed: "WhatsApp açılamadı. Yeniden deneyin.",
  copied: "Metin kopyalandı.",
  copyFailed: "Metin kopyalanamadı. Metni seçip kendiniz kopyalayın.",
});

/** The message as it goes: its lines kept, spaces at its ends dropped. */
const tidy = (text: string): string => text.trim();

/**
 * "WhatsApp'ı metinle aç" (ORTAK section 13, one standard in every program): a ready text for a
 * person, chosen among the ones that fit and changed if wanted; "WhatsApp'ı aç" opens the chat of
 * the person's Turkish mobile phone with it (main's `external:whatsapp`: the application when
 * installed, otherwise wa.me), and the user sends it in WhatsApp. "Metni kopyala" puts it on the
 * clipboard for the user's own messaging. Without a mobile phone only the copy works, and the
 * passive button says why. The program sends nothing.
 */
const WhatsAppDialog = ({
  isOpen,
  onClose,
  title,
  recipient,
  texts,
  initialTextId,
  onOpened,
  onCopied,
  testId,
}: WhatsAppDialogProps): ReactElement => {
  const client = useProgramClient();
  const words = WHATSAPP_DIALOG_TEXTS;
  const first = texts.find((each) => each.id === initialTextId) ?? texts.at(0);
  const [chosen, setChosen] = useState(first?.id ?? "");
  const [message, setMessage] = useState(first?.text ?? "");
  // The message's problem (under the field) and WhatsApp's (the dialog's own line).
  const [error, setError] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [isOpening, setOpening] = useState(false);
  const number = whatsAppNumber(recipient.phone);
  const choose = (id: string | null): void => {
    const next = texts.find((each) => each.id === id);
    if (next === undefined) return;
    setChosen(next.id);
    setMessage(next.text);
    setError(null);
    setFailure(null);
  };
  /** The message to hand on, or null with its problem shown under the field. */
  const checked = (): string | null => {
    const text = tidy(message);
    const problem =
      text === ""
        ? words.empty
        : text.length > WHATSAPP_TEXT_MAX
          ? words.tooLong
          : null;
    setError(problem);
    return problem === null ? text : null;
  };
  const open = async (): Promise<void> => {
    const text = checked();
    if (text === null || recipient.phone === null) return;
    setOpening(true);
    setFailure(null);
    const answer = await client.whatsapp
      .open({ phone: recipient.phone, text })
      .catch(() => null);
    setOpening(false);
    if (answer === null || answer.opened === null) {
      setFailure(answer?.error ?? words.failed);
      return;
    }
    toast.success(answer.opened === "app" ? words.opened : words.openedWeb);
    await onOpened?.({ id: chosen, text });
    onClose();
  };
  const copy = async (): Promise<void> => {
    const text = checked();
    if (text === null) return;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      toast.error(words.copyFailed);
      return;
    }
    toast.success(words.copied);
    await onCopied?.({ id: chosen, text });
  };
  return (
    <FormDialog
      isOpen={isOpen}
      onClose={onClose}
      title={title ?? words.title(recipient.name)}
      description={words.description}
      submitLabel={words.open}
      onSubmit={open}
      isSubmitting={isOpening}
      error={failure}
      isSubmitDisabled={number === null}
      {...(number === null ? { submitDisabledReason: words.noMobile } : {})}
      testId={testId}
    >
      <FormGrid>
        {texts.length < 2 ? null : (
          <FormGridItem span={12}>
            <Field label={words.choice}>
              {(props) => (
                <ChipGroup
                  id={props.id}
                  label={words.choice}
                  options={texts.map((each) => ({
                    value: each.id,
                    label: each.label,
                  }))}
                  value={chosen}
                  onChange={choose}
                />
              )}
            </Field>
          </FormGridItem>
        )}
        <FormGridItem span={12}>
          <ReadOnlyValue
            label={words.phone}
            value={
              number === null ? words.noPhone : formatPhone(recipient.phone)
            }
          />
        </FormGridItem>
        <FormGridItem span={12}>
          <Field label={words.message} error={error ?? undefined}>
            {(props) => (
              <Textarea
                {...props}
                rows={7}
                value={message}
                onChange={(event) => {
                  setMessage(event.target.value);
                  setError(null);
                  setFailure(null);
                }}
              />
            )}
          </Field>
        </FormGridItem>
        <FormGridItem span={12}>
          <WriteButton
            type="button"
            isWrite={false}
            variant={UIVariant.SECONDARY}
            size={UISize.SMALL}
            onClick={copy}
          >
            {words.copy}
          </WriteButton>
        </FormGridItem>
      </FormGrid>
    </FormDialog>
  );
};

export type { WhatsAppDialogProps, WhatsAppSent, WhatsAppText };
export { WHATSAPP_DIALOG_TEXTS, WhatsAppDialog };

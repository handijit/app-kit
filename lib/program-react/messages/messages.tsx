import { COMMON_MESSAGE_MARKS, fillMessage } from "@handijitcom/app-kit";
import type { MessageTextDefinition } from "@handijitcom/app-kit";
import { COMPANY_CHANNELS, SETTINGS_CHANNELS } from "@handijitcom/engine-kit";
import { Button, formatPhone, toast, UISize, UIVariant } from "@handijitcom/ui";
import { useEffect } from "react";
import type { ReactElement } from "react";
import { Whatsapp } from "react-bootstrap-icons";

import { useProgramClient } from "../program-context";
import { useLoad } from "../use-load";
import { WhatsAppDialog } from "../whatsapp-dialog";
import type { WhatsAppDialogProps } from "../whatsapp-dialog";

/** The names of the marks every text fills, when an engine says them its own way ("danışan"). */
type CommonMarks = Partial<Record<keyof typeof COMMON_MESSAGE_MARKS, string>>;

/** A ready text that fits a record, with the record's values for its marks. */
type MessageAsk<Kind extends string = string> = {
  readonly kind: Kind;
  readonly values: Readonly<Record<string, string | null | undefined>>;
};

type MessageDialogProps<Kind extends string = string> = Pick<
  WhatsAppDialogProps,
  "recipient" | "title" | "onClose" | "onOpened" | "onCopied"
> & {
  /** The program's ready texts (Ayarlar › Mesaj metinleri). */
  texts: readonly MessageTextDefinition<Kind>[];
  /** Those that fit this record, in order. */
  asks: readonly MessageAsk<Kind>[];
  commonMarks?: CommonMarks;
  /** Default engine-kit's. */
  channels?: { readonly settings?: string; readonly company?: string };
  testId?: string;
};

type Company = { readonly name?: string; readonly phone?: string | null };

/**
 * A record's message (7.2, ORTAK section 13: the program sends nothing): the ready texts that fit
 * it read from the settings, filled with the record's values, the person's name and the company's
 * name and phone, then `WhatsAppDialog`, where the user picks and changes one. Nothing shows until
 * the texts are read; a failure says so and closes it.
 */
const MessageDialog = <Kind extends string = string>({
  texts,
  asks,
  commonMarks,
  channels,
  onClose,
  testId = "message",
  ...dialog
}: MessageDialogProps<Kind>): ReactElement | null => {
  const client = useProgramClient();
  const load = useLoad(async () => {
    const [settings, company] = await Promise.all([
      client.run<Record<string, { value: unknown }>>(
        channels?.settings ?? SETTINGS_CHANNELS.get,
        { keys: texts.map((text) => text.setting) }
      ),
      client.run<Company | null>(channels?.company ?? COMPANY_CHANNELS.get),
    ]);
    return { settings, company };
  }, []);
  useEffect(() => {
    if (load.error === null) return;
    toast.error(load.error);
    onClose();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per failure
  }, [load.error]);
  if (load.data === null) return null;
  const { settings, company } = load.data;
  const marks = { ...COMMON_MESSAGE_MARKS, ...commonMarks };
  const common = {
    [marks.recipient]: dialog.recipient.name,
    [marks.company]: company?.name,
    [marks.phone]:
      typeof company?.phone === "string" ? formatPhone(company.phone) : null,
  };
  return (
    <WhatsAppDialog
      isOpen
      onClose={onClose}
      {...dialog}
      texts={asks.map((ask) => {
        const text = texts.find((each) => each.kind === ask.kind);
        const words =
          text === undefined ? undefined : settings[text.setting]?.value;
        return {
          id: ask.kind,
          label: text?.label ?? ask.kind,
          text: fillMessage(typeof words === "string" ? words : "", {
            ...common,
            ...ask.values,
          }),
        };
      })}
      testId={testId}
    />
  );
};

/**
 * A row's way to the message dialog: "Mesaj yaz" with WhatsApp's mark, small and without a
 * surface.
 */
const MessageButton = ({
  onClick,
  label = "Mesaj yaz",
}: {
  onClick: () => void;
  label?: string;
}): ReactElement => (
  <Button
    type="button"
    variant={UIVariant.GHOST}
    size={UISize.XSMALL}
    startIcon={<Whatsapp aria-hidden="true" />}
    onClick={(event) => {
      // The row's own click opens its record; this one only the message.
      event.stopPropagation();
      onClick();
    }}
  >
    {label}
  </Button>
);

/** A phone with its "Mesaj yaz" under it: a stacked cell keeps the table's width. */
const PhoneWithMessage = ({
  phone,
  onWrite,
  label,
}: {
  phone: string;
  onWrite: () => void;
  label?: string;
}): ReactElement => (
  <span className="hd-phone-message">
    <span className="hd-phone-message__phone">{formatPhone(phone)}</span>
    <MessageButton
      onClick={onWrite}
      {...(label === undefined ? {} : { label })}
    />
  </span>
);

export type { CommonMarks, MessageAsk, MessageDialogProps };
export { MessageButton, MessageDialog, PhoneWithMessage };

import { failureText, todayIso } from "@handijitcom/app-kit";
import { DateField, Field, Input, MoneyInput } from "@handijitcom/ui";
import { useState } from "react";
import type { ReactElement } from "react";

import { isBeingCorrected } from "../accept/use-accept-question";
import { useAppKit } from "../provider/app-kit-provider";
import { WriteFormDialog } from "../read-only/write-form-dialog";

/** A debt written by hand: how much (kuruş), of which day (ISO), what for ("" for nothing said). */
type Charge = { amount: number; date: string; description: string };

type ChargeDialogProps = {
  /** Whose debt it is, for the title ("Borç yaz · Ahmet Kara"). */
  party: string;
  /** The debt being corrected; left out, a new one. */
  value?: Charge | undefined;
  /** Writes it and closes the dialog; a thrown error is shown in it and it stays open. */
  onSave: (charge: Charge) => void | Promise<void>;
  onClose: () => void;
  /** The company's day (ISO), the last a debt may be of. Default today in Turkey. */
  today?: string;
  testId?: string;
};

/**
 * "Borç yaz" (8.32): a debt of the customer that comes from no job and no invoice. It is open
 * while it is on the screen, as every dialog a page draws by a condition.
 */
const ChargeDialog = ({
  party,
  value,
  onSave,
  onClose,
  today = todayIso(),
  testId,
}: ChargeDialogProps): ReactElement => {
  const words = useAppKit().labels.templates.charge;
  const [amount, setAmount] = useState<number | null>(value?.amount ?? null);
  const [date, setDate] = useState(value?.date ?? today);
  const [description, setDescription] = useState(value?.description ?? "");
  const [isAsked, setAsked] = useState(false);
  const [isSaving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const isMissing = amount === null || amount <= 0;
  const dayProblem =
    date === ""
      ? words.dateRequired
      : date > today
        ? words.dateAhead
        : undefined;
  const submit = async (): Promise<void> => {
    setAsked(true);
    if (isMissing || dayProblem !== undefined) return;
    setSaving(true);
    setProblem(null);
    try {
      await onSave({ amount, date, description: description.trim() });
    } catch (error) {
      if (!isBeingCorrected(error))
        setProblem(failureText(words.failed, error));
    } finally {
      setSaving(false);
    }
  };
  return (
    <WriteFormDialog
      isOpen
      onClose={onClose}
      title={`${value === undefined ? words.title : words.correct} · ${party}`}
      submitLabel={words.save}
      onSubmit={submit}
      isSubmitting={isSaving}
      error={problem ?? undefined}
      size="compact"
      testId={testId}
    >
      <Field
        label={words.amount}
        isRequired
        error={isAsked && isMissing ? words.amountRequired : undefined}
      >
        {(props) => (
          <MoneyInput
            {...props}
            name="amount"
            minorDigits={2}
            currency="TL"
            value={amount}
            onChange={setAmount}
          />
        )}
      </Field>
      <Field
        label={words.date}
        isRequired
        error={isAsked ? dayProblem : undefined}
      >
        {(props) => (
          <DateField
            {...props}
            name="date"
            max={today}
            value={date}
            onChange={(event) => setDate(event.target.value)}
          />
        )}
      </Field>
      <Field label={words.description}>
        {(props) => (
          <Input
            {...props}
            name="description"
            maxLength={200}
            autoComplete="off"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        )}
      </Field>
    </WriteFormDialog>
  );
};

export type { Charge, ChargeDialogProps };
export { ChargeDialog };

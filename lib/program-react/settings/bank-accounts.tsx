import { ProgramRefusalError } from "@handijitcom/app-kit";
import type { ProgramClient } from "@handijitcom/app-kit";
import { WriteButton } from "@handijitcom/app-kit/react";
import {
  BANK_ACCOUNTS_SETTING,
  MAX_BANK_ACCOUNTS,
  SETTINGS_CHANNELS,
} from "@handijitcom/engine-kit";
import type {
  BankAccountSetting,
  SuggestedBankAccount,
} from "@handijitcom/engine-kit";
import { formatIban, isIban } from "@handijitcom/tr";
import {
  Checkbox,
  Field,
  FormGrid,
  FormGridItem,
  Input,
  UISize,
  UIVariant,
} from "@handijitcom/ui";
import type { ReactElement } from "react";

const BANK_ACCOUNT_TEXTS = Object.freeze({
  title: "Banka hesapları",
  hint: "Müşterinizin ödeme yapacağı belgelerde, buradaki sırayla yazar.",
  bank: "Banka adı",
  iban: "IBAN",
  holder: "Hesap sahibi",
  holderHint: "Boşsa firmanızın adı yazar.",
  shown: "Belgelerde göster",
  add: "Banka hesabı ekle",
  suggest: (bank: string, iban: string) => `Ekle: ${bank} ${iban}`,
  up: "Yukarı al",
  remove: "Sil",
  row: (place: number) => `${place}. banka hesabı`,
  bankRequired: "Banka adını yazın.",
  ibanRequired: "IBAN yazın.",
  ibanWrong: "IBAN yanlış. TR ile başlayan 26 karakteri denetleyin.",
  ibanTwice: "Bu IBAN yukarıda yazılı.",
});

type BankAccounts = readonly BankAccountSetting[];
type Problems = Readonly<Record<string, string>>;

/** The accounts as they stand, what is offered beside them, and the version a change is saved over. */
type BankAccountsEntry = {
  readonly value: BankAccounts;
  readonly version: number | null;
  readonly suggested: readonly SuggestedBankAccount[];
};

/** An IBAN as it is kept, however it was pasted: no spaces, dots or dashes, in capitals. */
const plainIban = (typed: string): string =>
  typed.replace(/[\s\p{Pd}.]/gu, "").toUpperCase();

/** An IBAN as people read it, in fours; one not finished yet stays as it was typed. */
const readableIban = (typed: string): string =>
  formatIban(plainIban(typed)) ?? typed;

/** Reads the company's bank accounts; null in a program whose documents ask for no money. */
const readBankAccounts = async (
  client: ProgramClient
): Promise<BankAccountsEntry | null> => {
  try {
    const entries = await client.run<
      | Partial<
          Record<
            string,
            {
              value: unknown;
              version: number | null;
              suggested?: readonly SuggestedBankAccount[];
            }
          >
        >
      | null
      | undefined
    >(SETTINGS_CHANNELS.get, { keys: [BANK_ACCOUNTS_SETTING] });
    const entry = entries?.[BANK_ACCOUNTS_SETTING];
    return entry !== undefined && Array.isArray(entry.value)
      ? {
          value: (entry.value as BankAccounts).map((account) => ({
            ...account,
            iban: readableIban(account.iban),
          })),
          version: entry.version,
          suggested: entry.suggested ?? [],
        }
      : null;
  } catch (error) {
    // A program without a settings table has no accounts either.
    if (
      error instanceof ProgramRefusalError &&
      error.details?.["reason"] === "channelUnknown"
    )
      return null;
    throw error;
  }
};

/** Whether a row was opened and left: it is not saved and asks for nothing. */
const isEmptyRow = ({ bank, iban, holder }: BankAccountSetting): boolean =>
  `${bank}${iban}${holder}`.trim() === "";

/** The accounts as they are kept: no row left empty, no space around a word. */
const writtenAccounts = (rows: BankAccounts): BankAccounts =>
  rows
    .filter((row) => !isEmptyRow(row))
    .map(({ bank, iban, holder, isShown }) => ({
      bank: bank.trim(),
      iban: plainIban(iban),
      holder: holder.trim(),
      isShown,
    }));

const isSameAccounts = (one: BankAccounts, other: BankAccounts): boolean =>
  JSON.stringify(writtenAccounts(one)) ===
  JSON.stringify(writtenAccounts(other));

/** The name a row's problem is kept under among the company form's own (`bank.0.iban`). */
const problemKey = (index: number, field: string): string =>
  `bank.${String(index)}.${field}`;

/** What is wrong with the rows, before anything is asked. */
const checkBankAccounts = (
  rows: BankAccounts,
  words: typeof BANK_ACCOUNT_TEXTS
): Problems => {
  const seen = new Set<string>();
  return Object.fromEntries(
    rows.flatMap((row, index) => {
      if (isEmptyRow(row)) return [];
      const iban = plainIban(row.iban);
      const problem =
        iban === ""
          ? words.ibanRequired
          : !isIban(iban)
            ? words.ibanWrong
            : seen.has(iban)
              ? words.ibanTwice
              : null;
      seen.add(iban);
      return [
        ...(row.bank.trim() === ""
          ? [[problemKey(index, "bank"), words.bankRequired] as const]
          : []),
        ...(problem === null
          ? []
          : [[problemKey(index, "iban"), problem] as const]),
      ];
    })
  );
};

/** Saves the accounts and answers the version a later change is saved over. */
const saveBankAccounts = (
  client: ProgramClient,
  rows: BankAccounts,
  version: number | null
): Promise<number> =>
  client.run<number>(SETTINGS_CHANNELS.save, {
    key: BANK_ACCOUNTS_SETTING,
    value: writtenAccounts(rows),
    ...(version === null ? {} : { version }),
  });

/** The engine's refusal of a part of a saved row, under the row it was typed in. */
const refusedAccounts = (rows: BankAccounts, error: unknown): Problems => {
  if (!(error instanceof ProgramRefusalError)) return {};
  // The rows left empty were not sent, so the engine counts without them.
  const places = rows.flatMap((row, index) => (isEmptyRow(row) ? [] : [index]));
  return Object.fromEntries(
    error.fields.flatMap(({ field, message }) => {
      const [, at, part] = /^value\.(\d+)\.(\w+)$/.exec(field) ?? [];
      const place = places[Number(at)];
      return place === undefined
        ? []
        : [[problemKey(place, part as string), message] as const];
    })
  );
};

/**
 * Ayarlar › Firma › "Banka hesapları" (8.32): the accounts printed where a document asks for
 * money, in their order. Saved with the page's own button; one the program's till already has is
 * offered, never written by itself.
 */
const BankAccountFields = ({
  rows,
  suggested,
  errors,
  words,
  onChange,
}: {
  readonly rows: BankAccounts;
  readonly suggested: readonly SuggestedBankAccount[];
  readonly errors: Problems;
  readonly words: typeof BANK_ACCOUNT_TEXTS;
  /** `isMoved`: a row went or changed places, so a problem no longer stands beside its own. */
  readonly onChange: (rows: BankAccounts, isMoved: boolean) => void;
}): ReactElement => {
  const change = (index: number, part: Partial<BankAccountSetting>): void =>
    onChange(
      rows.map((row, at) => (at === index ? { ...row, ...part } : row)),
      false
    );
  const add = (account: SuggestedBankAccount): void =>
    onChange(
      [
        ...rows,
        {
          bank: account.bank,
          iban: readableIban(account.iban),
          holder: account.holder ?? "",
          isShown: true,
        },
      ],
      false
    );
  const text = (
    index: number,
    field: "bank" | "iban" | "holder"
  ): ReactElement => (
    <FormGridItem span={6}>
      <Field
        label={words[field]}
        isRequired={field !== "holder"}
        {...(field === "holder" ? { hint: words.holderHint } : {})}
        error={errors[problemKey(index, field)]}
      >
        {(props) => (
          <Input
            {...props}
            value={(rows[index] as BankAccountSetting)[field]}
            onChange={({ target }) =>
              change(index, {
                // Grouped once it is whole; one corrected in its middle keeps the caret there.
                [field]:
                  field === "iban" &&
                  target.selectionStart === target.value.length
                    ? readableIban(target.value)
                    : target.value,
              })
            }
          />
        )}
      </Field>
    </FormGridItem>
  );
  const written = new Set(rows.map(({ iban }) => plainIban(iban)));
  const isFull = rows.length >= MAX_BANK_ACCOUNTS;
  return (
    <section className="hd-bank-accounts" aria-label={words.title}>
      <h3 className="hd-bank-accounts__title">{words.title}</h3>
      <p className="hd-bank-accounts__hint">{words.hint}</p>
      {rows.map((row, index) => (
        <div
          // A row is its place: moving one moves what is written, not the boxes.
          key={index}
          role="group"
          aria-label={words.row(index + 1)}
          className="hd-bank-accounts__row"
        >
          <FormGrid>
            {text(index, "bank")}
            {text(index, "iban")}
            {text(index, "holder")}
            <FormGridItem span={6}>
              <div className="hd-bank-accounts__actions">
                <Checkbox
                  label={words.shown}
                  checked={row.isShown}
                  onChange={({ target }) =>
                    change(index, { isShown: target.checked })
                  }
                />
                {index > 0 && (
                  <WriteButton
                    type="button"
                    size={UISize.SMALL}
                    variant={UIVariant.GHOST}
                    onClick={() =>
                      onChange(
                        rows.toSpliced(
                          index - 1,
                          2,
                          row,
                          rows[index - 1] as BankAccountSetting
                        ),
                        true
                      )
                    }
                  >
                    {words.up}
                  </WriteButton>
                )}
                <WriteButton
                  type="button"
                  size={UISize.SMALL}
                  variant={UIVariant.GHOST}
                  onClick={() => onChange(rows.toSpliced(index, 1), true)}
                >
                  {words.remove}
                </WriteButton>
              </div>
            </FormGridItem>
          </FormGrid>
        </div>
      ))}
      <div className="hd-bank-accounts__actions">
        <WriteButton
          type="button"
          size={UISize.SMALL}
          variant={UIVariant.SECONDARY}
          disabled={isFull}
          onClick={() => add({ bank: "", iban: "" })}
        >
          {words.add}
        </WriteButton>
        {suggested
          .filter(({ iban }) => !written.has(plainIban(iban)))
          .map((account) => (
            <WriteButton
              type="button"
              size={UISize.SMALL}
              key={account.iban}
              variant={UIVariant.GHOST}
              disabled={isFull}
              onClick={() => add(account)}
            >
              {words.suggest(account.bank, readableIban(account.iban))}
            </WriteButton>
          ))}
      </div>
    </section>
  );
};

export type { BankAccounts, BankAccountsEntry };
export {
  BANK_ACCOUNT_TEXTS,
  BankAccountFields,
  checkBankAccounts,
  isSameAccounts,
  readBankAccounts,
  refusedAccounts,
  saveBankAccounts,
};

import type { ProgramClient, ProgramEraseSummary } from "@handijitcom/app-kit";
import { SettingsRow, WriteButton } from "@handijitcom/app-kit/react";
import {
  Alert,
  ConfirmDialog,
  Field,
  Input,
  toast,
  UIVariant,
} from "@handijitcom/ui";
import { useState } from "react";
import type { ReactElement } from "react";

import { sayError } from "../say-error";

/** "SİL" however it is typed: a small letter, a space, a keyboard without İ. */
const isWord = (typed: string): boolean =>
  typed.trim().toLocaleLowerCase("tr-TR").replaceAll("ı", "i") === "sil";

const count = (value: number): string => value.toLocaleString("tr-TR");

const ERASE_TEXTS = Object.freeze({
  row: "Tüm verileri sil",
  hint: "Bütün kayıtlar ve ayarlar silinir, program ilk kurulduğu gibi açılır. Önce yedek alınır.",
  button: "Tüm verileri sil",
  title: "Tüm veriler silinsin mi?",
  goes: "Şunlar silinir:",
  // No number: the data file counts only the records the engine itself defines.
  records: "Girdiğiniz bütün kayıtlar, örnek kayıtlar da",
  files: (files: number) => `${count(files)} fotoğraf ve ek dosya`,
  settings: "Firma bilgileri, logo ve bütün ayarlar",
  stays:
    "Lisansınız ve yedekleriniz kalır. Silmeden önce yeni bir yedek alınır; yedek alınamazsa hiçbir şey silinmez.",
  codeStays: "Kurtarma kodunuz da değişmez: yedekler aynı kodla açılır.",
  next: "Devam et",
  lastTitle: "Son onay: tüm veriler silinecek",
  lastBody:
    "Geri dönmenin tek yolu, silmeden önce alınan yedeği geri yüklemektir.",
  typeLabel: "Onaylamak için SİL yazın",
  typeError: "Silmek için bu kutuya SİL yazın.",
  confirm: "Hepsini sil",
  missing: (names: readonly string[]) =>
    `Yedeğe alınamayan dosyalar var, hiçbir şey silinmedi: ${names.slice(0, 5).join(", ")}${names.length > 5 ? ` ve ${count(names.length - 5)} dosya daha` : ""}. Yine de silerseniz bu dosyalar geri getirilemez.`,
  failed: "Silinemedi. Programı yeniden açıp deneyin.",
  filesLeft:
    "Kayıtlar silindi. Başka bir programda açık olan bazı ek dosyalar silinemedi.",
});

type EraseAllProps = {
  readonly client: ProgramClient;
  readonly isEncrypted: boolean;
  /** Opens the page anew; a test gives its own. */
  readonly reopen?: () => void;
};

/** The drafts and marks the page itself kept go too, then it is opened as on a first start. */
const reopenPage = (): void => {
  localStorage.clear();
  window.location.reload();
};

/**
 * "Tüm verileri sil" of Ayarlar › Yedekleme (8.16, ORTAK section 7): says what goes and what stays,
 * then asks a second time with a word to type.
 */
const EraseAll = ({
  client,
  isEncrypted,
  reopen = reopenPage,
}: EraseAllProps): ReactElement => {
  const words = ERASE_TEXTS;
  const [summary, setSummary] = useState<ProgramEraseSummary | null>(null);
  const [step, setStep] = useState<"closed" | "what" | "last">("closed");
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState<readonly string[]>([]);
  const [failure, setFailure] = useState<string | null>(null);
  const files = summary?.files ?? 0;
  const close = (): void => setStep("closed");
  const ask = async (): Promise<void> => {
    try {
      setSummary(await client.backups.eraseSummary());
    } catch (cause) {
      toast.error(sayError(cause, words.failed));
      return;
    }
    setTyped("");
    setError(null);
    setMissing([]);
    setFailure(null);
    setStep("what");
  };
  const erase = async (): Promise<void> => {
    if (!isWord(typed)) {
      setError(words.typeError);
      return;
    }
    setFailure(null);
    try {
      const answer = await client.backups.eraseAll(missing.length > 0);
      if (answer.erased) {
        if (answer.areFilesLeft === true) toast.warning(words.filesLeft);
        reopen();
        return;
      }
      if (answer.missing !== undefined) setMissing(answer.missing);
      else setFailure(answer.refusal?.message ?? words.failed);
    } catch (cause) {
      setFailure(sayError(cause, words.failed));
    }
  };
  return (
    <>
      <SettingsRow label={words.row} hint={words.hint}>
        <WriteButton
          type="button"
          variant={UIVariant.DANGER}
          onClick={() => void ask()}
        >
          {words.button}
        </WriteButton>
      </SettingsRow>
      <ConfirmDialog
        isOpen={step === "what"}
        kind="destructive"
        title={words.title}
        description={words.goes}
        confirmLabel={words.next}
        onClose={close}
        onConfirm={() => setStep("last")}
        testId="erase-what"
      >
        <ul className="hd-app-erase__list">
          <li>{words.records}</li>
          {files > 0 && <li>{words.files(files)}</li>}
          <li>{words.settings}</li>
        </ul>
        <p className="hd-app-key__text">
          {isEncrypted ? `${words.stays} ${words.codeStays}` : words.stays}
        </p>
      </ConfirmDialog>
      <ConfirmDialog
        isOpen={step === "last"}
        kind="destructive"
        title={words.lastTitle}
        description={words.lastBody}
        confirmLabel={words.confirm}
        onClose={close}
        onConfirm={erase}
        testId="erase-last"
      >
        {missing.length > 0 && (
          <Alert tone="warning">{words.missing(missing)}</Alert>
        )}
        {failure !== null && <Alert tone="danger">{failure}</Alert>}
        <Field label={words.typeLabel} error={error ?? undefined}>
          {(props) => (
            <Input
              {...props}
              value={typed}
              autoComplete="off"
              onChange={(event) => {
                setTyped(event.target.value);
                setError(null);
              }}
            />
          )}
        </Field>
      </ConfirmDialog>
    </>
  );
};

export { ERASE_TEXTS, EraseAll };

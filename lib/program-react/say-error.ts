import { ProgramRefusalError } from "@handijitcom/app-kit";

const FAILED = "İşlem yapılamadı. Yeniden deneyin.";

/** A failure in the user's words: a refusal says what to do, a fault never shows its text. */
const sayError = (error: unknown, fallback: string = FAILED): string =>
  error instanceof ProgramRefusalError ? error.message : fallback;

export { sayError };

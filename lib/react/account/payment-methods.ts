import type { useAppKit } from "../provider/app-kit-provider";

/** The ways to pay every program knows. */
type PaymentMethod = "cash" | "card" | "transfer";

/** A way to pay of the program's own ("Yemek kartı", "Çek"), named by it. */
type PaymentMethodOption<Method extends string = string> = {
  readonly value: Method;
  readonly label: string;
  /** It goes to a bank account, which is asked for (`banks`). Default: a transfer's. */
  readonly needsBank?: boolean;
  /** Money over the total is given back out of it. Default: cash's. */
  readonly givesChange?: boolean;
};

/** A bank account money can go to. */
type BankOption = { readonly id: string; readonly name: string };

type AccountWords = ReturnType<
  typeof useAppKit
>["labels"]["templates"]["account"];

const DEFAULT_METHODS: readonly PaymentMethod[] = ["cash", "card", "transfer"];

/** The ways to pay with their names and rules filled in. */
const methodsOf = <Method extends string>(
  methods: readonly (Method | PaymentMethodOption<Method>)[] | undefined,
  words: AccountWords
): readonly Required<PaymentMethodOption<Method>>[] => {
  const known: Readonly<Record<string, string>> = {
    cash: words.cash,
    card: words.card,
    transfer: words.transfer,
  };
  const offered =
    methods ?? (DEFAULT_METHODS as readonly string[] as readonly Method[]);
  return offered.map((method) => {
    const option =
      typeof method === "string"
        ? { value: method, label: known[method] ?? method }
        : method;
    return {
      needsBank: option.value === "transfer",
      givesChange: option.value === "cash",
      ...option,
    };
  });
};

export type { BankOption, PaymentMethod, PaymentMethodOption };
export { methodsOf };

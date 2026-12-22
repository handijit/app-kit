import { failureText } from "@handijitcom/app-kit";
import { Alert, Button, UISize, UIVariant } from "@handijitcom/ui";
import { useId, useState } from "react";
import type { ReactElement } from "react";

import { useAppKit } from "../provider/app-kit-provider";

type DiagnosticsPanelProps = {
  /**
   * Makes the bundle and saves it where the user chooses (main: `createDiagnostics`, then a save
   * dialog). Answers where it went, or null when the user cancelled.
   */
  onCreate: () => Promise<string | null>;
};

/**
 * "Tanılama paketi": what goes into the file support asks for, what never does, and the button
 * that makes it. Help and Settings show it.
 */
const DiagnosticsPanel = ({
  onCreate,
}: DiagnosticsPanelProps): ReactElement => {
  const { labels } = useAppKit();
  const words = labels.diagnostics;
  const titleId = useId();
  const [isBusy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(
    null
  );
  return (
    <section className="hd-diagnostics" aria-labelledby={titleId}>
      <h3 id={titleId} className="hd-diagnostics__title">
        {words.title}
      </h3>
      <p className="hd-diagnostics__description">{words.description}</p>
      <div className="hd-diagnostics__lists">
        <div>
          <h4 className="hd-diagnostics__heading">{words.includes}</h4>
          <ul>
            {words.included.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
        <div>
          <h4 className="hd-diagnostics__heading">{words.excludes}</h4>
          <ul>
            {words.excluded.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      </div>
      <Button
        type="button"
        variant={UIVariant.SECONDARY}
        size={UISize.SMALL}
        disabled={isBusy}
        onClick={() => {
          setBusy(true);
          setResult(null);
          onCreate()
            .then((where) => {
              if (where !== null)
                setResult({ ok: true, text: `${words.created}: ${where}` });
            })
            .catch((cause: unknown) => {
              setResult({ ok: false, text: failureText(words.title, cause) });
            })
            .finally(() => {
              setBusy(false);
            });
        }}
      >
        {words.create}
      </Button>
      {result !== null && (
        <Alert tone={result.ok ? "success" : "danger"}>
          <span role={result.ok ? "status" : undefined}>{result.text}</span>
        </Alert>
      )}
    </section>
  );
};

export type { DiagnosticsPanelProps };
export { DiagnosticsPanel };

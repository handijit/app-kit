import type { KeyBinding } from "@handijitcom/app-kit";
import { Button, UISize, UIVariant } from "@handijitcom/ui";
import { useId } from "react";
import type { ReactElement } from "react";

import { DiagnosticsPanel } from "../diagnostics/diagnostics-panel";
import { KeyboardMap } from "../keymap/keyboard-map";
import { Page } from "../page/page";
import { useAppKit } from "../provider/app-kit-provider";

/** A guide the Help screen lists: a page of the manual, a video, a tour of one screen. */
type HelpTopic = {
  id: string;
  title: string;
  description?: string;
  onOpen: () => void;
};

type HelpScreenProps = {
  program: { name: string; version: string };
  topics?: readonly HelpTopic[];
  /** The program's whole keyboard map. */
  bindings?: readonly KeyBinding[];
  support?: { email?: string; phone?: string; hours?: string };
  /** Starts the product tour again (the program's `Tour` of `@handijitcom/ui`). */
  onStartTour?: () => void;
  /** Makes the diagnostics bundle (`DiagnosticsPanel`). */
  onCreateDiagnostics?: () => Promise<string | null>;
};

/**
 * The Help screen every program has: its guides, its keyboard map, the tour again, how to reach
 * support and the diagnostics bundle, with the program's version.
 */
const HelpScreen = ({
  program,
  topics = [],
  bindings = [],
  support,
  onStartTour,
  onCreateDiagnostics,
}: HelpScreenProps): ReactElement => {
  const { labels } = useAppKit();
  const words = labels.help;
  const guidesId = useId();
  const shortcutsId = useId();
  const supportId = useId();
  return (
    <Page
      title={words.title}
      subtitle={`${program.name} · ${words.version(program.version)}`}
      layout="scroll"
      actions={
        onStartTour === undefined ? undefined : (
          <Button
            type="button"
            variant={UIVariant.SECONDARY}
            size={UISize.SMALL}
            onClick={onStartTour}
          >
            {words.startTour}
          </Button>
        )
      }
    >
      <div className="hd-help">
        {topics.length > 0 && (
          <section className="hd-help__section" aria-labelledby={guidesId}>
            <h2 id={guidesId} className="hd-help__heading">
              {words.guides}
            </h2>
            <ul className="hd-help__topics">
              {topics.map((topic) => (
                <li key={topic.id}>
                  <button
                    type="button"
                    className="hd-help__topic"
                    onClick={topic.onOpen}
                  >
                    <strong>{topic.title}</strong>
                    {topic.description !== undefined && (
                      <span>{topic.description}</span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
        {bindings.length > 0 && (
          <section className="hd-help__section" aria-labelledby={shortcutsId}>
            <h2 id={shortcutsId} className="hd-help__heading">
              {words.shortcuts}
            </h2>
            <KeyboardMap bindings={bindings} />
          </section>
        )}
        {support !== undefined && (
          <section className="hd-help__section" aria-labelledby={supportId}>
            <h2 id={supportId} className="hd-help__heading">
              {words.support}
            </h2>
            <dl className="hd-help__support">
              {support.email !== undefined && (
                <div>
                  <dt>{words.email}</dt>
                  <dd>{support.email}</dd>
                </div>
              )}
              {support.phone !== undefined && (
                <div>
                  <dt>{words.phone}</dt>
                  <dd>{support.phone}</dd>
                </div>
              )}
              {support.hours !== undefined && (
                <div>
                  <dt>{words.hours}</dt>
                  <dd>{support.hours}</dd>
                </div>
              )}
            </dl>
          </section>
        )}
        {onCreateDiagnostics !== undefined && (
          <section className="hd-help__section">
            <DiagnosticsPanel onCreate={onCreateDiagnostics} />
          </section>
        )}
      </div>
    </Page>
  );
};

export type { HelpScreenProps, HelpTopic };
export { HelpScreen };

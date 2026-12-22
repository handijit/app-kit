import {
  focusFirstInvalid,
  isMainActionKey,
  UISize,
  UIVariant,
} from "@handijitcom/ui";
import { useEffect, useLayoutEffect, useRef } from "react";
import type { ReactElement, ReactNode } from "react";

import { CardScope } from "../layout/content-card";
import { hasOpenDialog } from "../platform/has-open-dialog";
import { SettingsLayout } from "../settings/settings-layout";
import type { SettingsSection } from "../settings/settings-layout";
import { useAppKit } from "../provider/app-kit-provider";
import { useReadOnly } from "../read-only/read-only-provider";
import { WriteButton } from "../read-only/write-button";
import { useUnsavedWork } from "../unsaved-work/unsaved-work";
import { ShellBar, useInShell } from "../shell/shell-bar";
import { SettingsSectionContext } from "./settings-section-context";
import { TemplateHeader } from "./template-header";

/** How long a chosen card stays pinned in view while the cards above it load (3.1.4). */
const PIN_MS = 1500;

/** A section of the settings page with its content and its save. */
type SettingsPageSection<Id extends string> = SettingsSection<Id> & {
  /** One sentence under the section's name: where it shows ("Fatura, fiş ve raporların başında görünür."). */
  description?: string;
  /** The section's fields: a `FormGrid`, label above. */
  content: ReactNode;
  /** Saves the section; given, a sticky "Kaydet" stands at the section's bottom right. */
  onSave?: () => void | Promise<void>;
  /** Something changed: "Kaydet" is offered and leaving asks first. */
  isDirty?: boolean;
  isSaving?: boolean;
  /**
   * 7.3: `false` for a section kept outside the company's file; any other's "Kaydet" is greyed
   * with the reason while the program is read-only.
   */
  isWrite?: boolean;
};

type SettingsPageProps<Id extends string> = {
  /** Default `templates.settings.title`. */
  title?: string;
  sections: readonly SettingsPageSection<Id>[];
  /** The section shown. */
  current: Id;
  onSelect: (id: Id) => void;
  /** Under the section list: the version, an update button. */
  aside?: ReactNode;
  /** The sentence of a passive "Kaydet": nothing changed yet. */
  nothingToSave?: string;
  testId?: string;
};

/** The nearest ancestor that scrolls its content: the shell's content pane, never the window. */
const scrollingPane = (from: HTMLElement): HTMLElement | null => {
  for (
    let node = from.parentElement;
    node !== null && node !== document.body;
    node = node.parentElement
  ) {
    const { overflowY } = getComputedStyle(node);
    if (overflowY === "auto" || overflowY === "scroll") return node;
  }
  return null;
};

/**
 * The settings page (TASARIM §3, the approved canvas): the sections' list at the left, every
 * section a card at the right — its name, one sentence, its fields and its own "Kaydet"; choosing
 * a section brings its card into view. There are no feature switches (4.0): a program has a
 * module or it does not. Leaving with unsaved changes asks first.
 */
const SettingsPage = <Id extends string>({
  title,
  sections,
  current,
  onSelect,
  aside,
  nothingToSave,
  testId,
}: SettingsPageProps<Id>): ReactElement => {
  const { labels } = useAppKit();
  const words = labels.templates.settings;
  const all: readonly SettingsSection<Id>[] = sections;
  const isReadOnly = useReadOnly() !== null;
  useUnsavedWork(sections.some((item) => item.isDirty === true));
  const isInShell = useInShell();
  const cardId = (id: string): string => `hd-settings-${id}`;
  // The card the pane keeps in view while the cards above it still grow (their data loads after
  // the scroll, 3.1.4); the user's own scroll, or a quiet second, lets it go.
  const pinned = useRef<Id | null>(null);
  const release = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  /** Scrolls only the cards' pane to a card (2.1): `scrollIntoView` also scrolled the window. */
  const scrollToCard = (id: Id, behavior: ScrollBehavior): void => {
    const card = document.getElementById(cardId(id));
    if (card === null) return;
    const pane = scrollingPane(card);
    if (pane === null) return;
    pane.scrollTo({
      top:
        pane.scrollTop +
        card.getBoundingClientRect().top -
        pane.getBoundingClientRect().top,
      behavior,
    });
  };
  const bringIntoView = (id: Id, behavior: ScrollBehavior): void => {
    pinned.current = id;
    clearTimeout(release.current);
    release.current = setTimeout(() => {
      pinned.current = null;
    }, PIN_MS);
    scrollToCard(id, behavior);
  };
  // The list leads to the card: it is marked and its pane scrolls to it.
  const select = (id: Id): void => {
    onSelect(id);
    bringIntoView(id, "smooth");
  };
  // 3.1.3: opened on a section (a route, a program that draws the page anew per section), the
  // page shows that card, not the first one with the chosen one only marked.
  useLayoutEffect(() => {
    if (current !== all[0]?.id) bringIntoView(current, "instant");
    // Only on opening; later choices scroll in `select`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // 3.1.4: a card above the chosen one that grows (Firma filled in after loading)
  // pushed the chosen card down the pane; while it is pinned, the pane follows it.
  const cardIds = all.map((item) => item.id).join(" ");
  useEffect(() => {
    if (typeof ResizeObserver === "undefined") return undefined;
    const cards = all
      .map((item) => document.getElementById(cardId(item.id)))
      .filter((card): card is HTMLElement => card !== null);
    const pane = cards[0] === undefined ? null : scrollingPane(cards[0]);
    const observer = new ResizeObserver(() => {
      if (pinned.current !== null) scrollToCard(pinned.current, "instant");
    });
    for (const card of cards) observer.observe(card);
    const letGo = (): void => {
      pinned.current = null;
    };
    const events = ["wheel", "touchstart", "keydown", "pointerdown"] as const;
    for (const name of events) pane?.addEventListener(name, letGo);
    return () => {
      observer.disconnect();
      for (const name of events) pane?.removeEventListener(name, letGo);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cardIds]);
  useEffect(() => () => clearTimeout(release.current), []);
  return (
    <section className="hd-tpl hd-tpl--settings" data-testid={testId}>
      {/* 2.0 (the approved canvas): the page's name is the top bar's title inside `AppShell`. */}
      {isInShell ? (
        <ShellBar title={title ?? words.title} />
      ) : (
        <TemplateHeader title={title ?? words.title} />
      )}
      <SettingsLayout
        sections={all}
        current={current}
        onSelect={select}
        aside={aside}
      >
        {sections.map((section) => (
          <section
            key={section.id}
            id={cardId(section.id)}
            className="hd-settings-page__card"
            // 6.0 (TASARIM §5): Enter in a one-line field (⌘↵ anywhere) is the section's Kaydet.
            onKeyDown={(event) => {
              if (
                section.onSave === undefined ||
                section.isDirty !== true ||
                section.isSaving === true ||
                (isReadOnly && section.isWrite !== false) ||
                hasOpenDialog() ||
                !isMainActionKey(event)
              )
                return;
              event.preventDefault();
              const card = event.currentTarget;
              void Promise.resolve(section.onSave()).finally(() => {
                setTimeout(() => focusFirstInvalid(card), 0);
              });
            }}
          >
            <header className="hd-settings-page__head">
              <h2 className="hd-tpl__section-title">{section.label}</h2>
              {section.description !== undefined && (
                <p className="hd-settings-page__lead">{section.description}</p>
              )}
            </header>
            <div className="hd-settings-page__fields">
              <SettingsSectionContext.Provider value={section.id}>
                <CardScope>{section.content}</CardScope>
              </SettingsSectionContext.Provider>
            </div>
            {section.onSave !== undefined && (
              <footer className="hd-settings-page__save">
                <WriteButton
                  type="button"
                  isWrite={section.isWrite !== false}
                  // One primary per view (TASARIM §6): with several saving sections on the page,
                  // only a section with changes offers its Kaydet as the primary.
                  variant={
                    section.isDirty === true
                      ? UIVariant.PRIMARY
                      : UIVariant.SECONDARY
                  }
                  size={UISize.MEDIUM}
                  isLoading={section.isSaving}
                  disabled={section.isDirty !== true}
                  disabledReason={nothingToSave}
                  onClick={() => void section.onSave?.()}
                >
                  {words.save}
                </WriteButton>
              </footer>
            )}
          </section>
        ))}
      </SettingsLayout>
    </section>
  );
};

export type { SettingsPageProps, SettingsPageSection };
export { SettingsPage };

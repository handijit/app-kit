import { Button, Switch, UISize, UIVariant } from "@handijitcom/ui";
import { useEffect, useLayoutEffect } from "react";
import type { ReactElement, ReactNode } from "react";

import { SettingsLayout } from "../settings/settings-layout";
import type { SettingsSection } from "../settings/settings-layout";
import { useAppKit } from "../provider/app-kit-provider";
import { useUnsavedWork } from "../unsaved-work/unsaved-work";
import { ShellBar, useInShell } from "../shell/shell-bar";
import { SettingsSectionContext } from "./settings-section-context";
import { useSettingsTarget } from "./settings-target";
import { TemplateHeader } from "./template-header";

/** The id of the optional features' section. */
const FEATURES_SECTION = "features";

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
};

/** An optional feature: off by default, turned on here (TASARIM §1). */
type FeatureToggle = {
  id: string;
  /** Its name, as the menu item it shows ("Randevular"). */
  label: string;
  /** One sentence: what turning it on adds. */
  description: string;
  isOn: boolean;
  onChange: (isOn: boolean) => void;
};

type SettingsPageProps<Id extends string> = {
  /** Default `templates.settings.title`. */
  title?: string;
  sections: readonly SettingsPageSection<Id>[];
  /** The section shown; `"features"` is the Özellikler section. */
  current: Id | typeof FEATURES_SECTION;
  onSelect: (id: Id | typeof FEATURES_SECTION) => void;
  /** The optional features; given, "Özellikler" is the last section. */
  features?: readonly FeatureToggle[];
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
 * a section brings its card into view. "Özellikler" comes first: every optional feature as one row
 * (name, one sentence, a switch); the shell hides a feature's menu items while it is off
 * (`AppShell`'s `enabledFeatures`). Leaving with unsaved changes asks first.
 */
const SettingsPage = <Id extends string>({
  title,
  sections,
  current,
  onSelect,
  features,
  aside,
  nothingToSave,
  testId,
}: SettingsPageProps<Id>): ReactElement => {
  const { labels } = useAppKit();
  const words = labels.templates.settings;
  const all: SettingsSection<Id | typeof FEATURES_SECTION>[] = [
    ...(features === undefined
      ? []
      : [{ id: FEATURES_SECTION, label: words.features } as const]),
    ...sections,
  ];
  useUnsavedWork(sections.some((item) => item.isDirty === true));
  const isInShell = useInShell();
  const cardId = (id: string): string => `hd-settings-${id}`;
  /** Scrolls only the cards' pane to a card (2.1): `scrollIntoView` also scrolled the window. */
  const bringIntoView = (
    id: Id | typeof FEATURES_SECTION,
    behavior: ScrollBehavior
  ): void => {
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
  // The list leads to the card: it is marked and its pane scrolls to it.
  const select = (id: Id | typeof FEATURES_SECTION): void => {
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
  // A section asked for from elsewhere (the trial's "Abone ol" → Abonelik, 3.1) opens once.
  const target = useSettingsTarget();
  const asked = target?.section ?? null;
  useEffect(() => {
    if (target === null || asked === null) return;
    if (all.some((item) => item.id === asked))
      select(asked as Id | typeof FEATURES_SECTION);
    target.consume();
  });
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
        {features !== undefined && (
          <section
            id={cardId(FEATURES_SECTION)}
            className="hd-settings-page__card"
          >
            <header className="hd-settings-page__head">
              <h2 className="hd-tpl__section-title">{words.features}</h2>
              <p className="hd-settings-page__lead">
                {words.featuresDescription}
              </p>
            </header>
            <ul className="hd-features">
              {features.map((feature) => (
                <li key={feature.id} className="hd-features__row">
                  <Switch
                    label={
                      <span className="hd-features__name">{feature.label}</span>
                    }
                    hint={feature.description}
                    isLabelFirst
                    className="hd-features__switch"
                    checked={feature.isOn}
                    onChange={(event) => feature.onChange(event.target.checked)}
                  />
                </li>
              ))}
            </ul>
          </section>
        )}
        {sections.map((section) => (
          <section
            key={section.id}
            id={cardId(section.id)}
            className="hd-settings-page__card"
          >
            <header className="hd-settings-page__head">
              <h2 className="hd-tpl__section-title">{section.label}</h2>
              {section.description !== undefined && (
                <p className="hd-settings-page__lead">{section.description}</p>
              )}
            </header>
            <div className="hd-settings-page__fields">
              <SettingsSectionContext.Provider value={section.id}>
                {section.content}
              </SettingsSectionContext.Provider>
            </div>
            {section.onSave !== undefined && (
              <footer className="hd-settings-page__save">
                <Button
                  variant={UIVariant.PRIMARY}
                  size={UISize.MEDIUM}
                  isLoading={section.isSaving}
                  disabled={section.isDirty !== true}
                  disabledReason={nothingToSave}
                  onClick={() => void section.onSave?.()}
                >
                  {words.save}
                </Button>
              </footer>
            )}
          </section>
        ))}
      </SettingsLayout>
    </section>
  );
};

export type { FeatureToggle, SettingsPageProps, SettingsPageSection };
export { FEATURES_SECTION, SettingsPage };

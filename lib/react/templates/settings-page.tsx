import { Button, Switch, UISize, UIVariant } from "@handijitcom/ui";
import type { ReactElement, ReactNode } from "react";

import { SettingsLayout } from "../settings/settings-layout";
import type { SettingsSection } from "../settings/settings-layout";
import { useAppKit } from "../provider/app-kit-provider";
import { useUnsavedWork } from "../unsaved-work/unsaved-work";
import { TemplateHeader } from "./template-header";

/** The id of the optional features' section. */
const FEATURES_SECTION = "features";

/** A section of the settings page with its content and its save. */
type SettingsPageSection<Id extends string> = SettingsSection<Id> & {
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

/**
 * The settings page (TASARIM §3): sections at the left, the chosen one at the right with its
 * fields (label above) and a sticky "Kaydet" at its bottom right; leaving with unsaved changes
 * asks first. "Özellikler" lists every optional feature as one row (name, one sentence, a switch);
 * the shell hides a feature's menu items while it is off (`AppShell`'s `enabledFeatures`).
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
    ...sections,
    ...(features === undefined
      ? []
      : [{ id: FEATURES_SECTION, label: words.features } as const]),
  ];
  const section = sections.find((item) => item.id === current);
  useUnsavedWork(section?.isDirty === true);
  return (
    <section className="hd-tpl hd-tpl--settings" data-testid={testId}>
      <TemplateHeader title={title ?? words.title} />
      <SettingsLayout
        sections={all}
        current={current}
        onSelect={onSelect}
        aside={aside}
      >
        {current === FEATURES_SECTION && features !== undefined ? (
          <div className="hd-settings-page__section">
            <p className="hd-settings-page__lead">
              {words.featuresDescription}
            </p>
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
          </div>
        ) : (
          <div className="hd-settings-page__section">
            <div className="hd-settings-page__fields">{section?.content}</div>
            {section?.onSave !== undefined && (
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
          </div>
        )}
      </SettingsLayout>
    </section>
  );
};

export type { FeatureToggle, SettingsPageProps, SettingsPageSection };
export { FEATURES_SECTION, SettingsPage };

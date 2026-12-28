import type { ReactElement } from "react";

import { SectionCard, useSectionSaves } from "../settings/section-card";
import type { SectionCardContent } from "../settings/section-card";
import { LeaveQuestion } from "../unsaved-work/leave-question";

/** A group of rules as a card. */
type RulesPanelSection = SectionCardContent & {
  /** Unique in the panel. */
  id: string;
  /** The rules' name ("Çalışma saatleri", "Gecikme"). */
  label: string;
};

type RulesPanelProps = {
  sections: readonly RulesPanelSection[];
  /** The sentence of a passive "Kaydet": nothing changed yet. */
  nothingToSave?: string;
  testId?: string;
};

/**
 * The "Kurallar" tab of a page (8.0, TASARIM §2): each group of rules is a card with its own sticky
 * "Kaydet", as in Ayarlar; spread `useSettingsForm`'s answer into a section. Leaving the page, or
 * the tab of a `ListPage` it is the `panel` of, asks first while something is unsaved.
 */
const RulesPanel = ({
  sections,
  nothingToSave,
  testId,
}: RulesPanelProps): ReactElement => {
  const { saves, save } = useSectionSaves(sections);
  return (
    <div className="hd-rules" data-testid={testId}>
      {sections.map((section) => (
        <SectionCard
          key={section.id}
          {...section}
          saves={saves}
          nothingToSave={nothingToSave}
        />
      ))}
      <LeaveQuestion
        isDirty={sections.some((section) => section.isDirty === true)}
        save={save}
      />
    </div>
  );
};

export type { RulesPanelProps, RulesPanelSection };
export { RulesPanel };

import {
  focusFirstInvalid,
  isMainActionKey,
  toast,
  UISize,
  UIVariant,
} from "@handijitcom/ui";
import { useRef, useState } from "react";
import type { ReactElement, ReactNode } from "react";

import { useUnreadableCheck } from "../fields/use-unreadable-check";
import { CardScope } from "../layout/content-card";
import { hasOpenDialog } from "../platform/has-open-dialog";
import { useAppKit } from "../provider/app-kit-provider";
import { useReadOnly } from "../read-only/read-only-provider";
import { WriteButton } from "../read-only/write-button";
import { useFooterClearance } from "../shell/footer-clearance";
import { SectionToolsContext } from "../templates/panel-lists";
import { SettingsSectionContext } from "../templates/settings-section-context";

/** What a card of settings or rules holds, and its save. */
type SectionCardContent = {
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

type SectionCardProps = SectionCardContent & {
  /** The section's id: a wizard drawn in it warns with it. */
  id: string;
  /** The card's heading. */
  label: string;
  /** The card's element id. */
  cardId?: string;
  /** The sentence of a passive "Kaydet": nothing changed yet. */
  nothingToSave?: string;
};

/** One section as a card: its name, one sentence, its fields and its own sticky "Kaydet". */
const SectionCard = ({
  id,
  label,
  cardId,
  nothingToSave,
  description,
  content,
  onSave,
  isDirty = false,
  isSaving = false,
  isWrite = true,
}: SectionCardProps): ReactElement => {
  const { labels } = useAppKit();
  const isLocked = useReadOnly() !== null && isWrite;
  const [tools, setTools] = useState<HTMLElement | null>(null);
  const footerRef = useFooterClearance<HTMLElement>();
  const cardRef = useRef<HTMLElement>(null);
  const unreadableIn = useUnreadableCheck();
  const save = async (): Promise<void> => {
    const unreadable = unreadableIn(cardRef.current);
    if (unreadable === null) await onSave?.();
    else toast.error(unreadable);
  };
  return (
    <section
      ref={cardRef}
      id={cardId}
      className="hd-settings-page__card"
      // 6.0 (TASARIM §5): Enter in a one-line field (⌘↵ anywhere) is the section's Kaydet.
      onKeyDown={(event) => {
        if (
          onSave === undefined ||
          !isDirty ||
          isSaving ||
          isLocked ||
          hasOpenDialog() ||
          !isMainActionKey(event)
        )
          return;
        event.preventDefault();
        const card = event.currentTarget;
        void save().finally(() => {
          setTimeout(() => focusFirstInvalid(card), 0);
        });
      }}
    >
      <header className="hd-settings-page__head">
        <h2 className="hd-tpl__section-title">{label}</h2>
        {description !== undefined && (
          <p className="hd-settings-page__lead">{description}</p>
        )}
        {/* A small list of the section draws its "Yeni …" here (`useListActionPlace`). */}
        <div ref={setTools} className="hd-settings-page__tools" />
      </header>
      <div className="hd-settings-page__fields">
        <SettingsSectionContext.Provider value={id}>
          <SectionToolsContext.Provider value={tools}>
            <CardScope>{content}</CardScope>
          </SectionToolsContext.Provider>
        </SettingsSectionContext.Provider>
      </div>
      {onSave !== undefined && (
        <footer ref={footerRef} className="hd-settings-page__save">
          <WriteButton
            type="button"
            isWrite={isWrite}
            // One primary per view (TASARIM §6): with several saving sections on the page,
            // only a section with changes offers its Kaydet as the primary.
            variant={isDirty ? UIVariant.PRIMARY : UIVariant.SECONDARY}
            size={UISize.MEDIUM}
            isLoading={isSaving}
            disabled={!isDirty}
            disabledReason={nothingToSave}
            onClick={() => save()}
          >
            {labels.templates.settings.save}
          </WriteButton>
        </footer>
      )}
    </section>
  );
};

export type { SectionCardContent, SectionCardProps };
export { SectionCard };

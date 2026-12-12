import { useRef } from "react";
import type { KeyboardEvent, ReactElement, ReactNode } from "react";

import { useAppKit } from "../provider/app-kit-provider";

/** A section of the settings screen. */
type SettingsSection<Id extends string> = {
  /** Unique among the sections; the program keeps the current one in its route. */
  id: Id;
  /** Its name in the list and the content region's accessible name. */
  label: string;
  /** Drawn before the name (`aria-hidden`). */
  icon?: ReactNode;
  /** Written as `data-tour` on the button. */
  tourId?: string;
};

type SettingsLayoutProps<Id extends string> = {
  /** The sections, in order. */
  sections: readonly SettingsSection<Id>[];
  /** The section shown. */
  current: Id;
  /** Shows another section (`replace` the route, so Back leaves Settings). */
  onSelect: (id: Id) => void;
  /** Under the list: the program's version, an update button. */
  aside?: ReactNode;
  /** The accessible name of the list (default the provider's `settings.sections`). */
  label?: string;
  /** The current section's content. */
  children: ReactNode;
};

/**
 * The settings screen: sections on the left (↑ ↓ Home End move between them), the chosen one
 * on the right. Unknown `current` ids show the first section's name on the region.
 */
const SettingsLayout = <Id extends string>({
  sections,
  current,
  onSelect,
  aside,
  label,
  children,
}: SettingsLayoutProps<Id>): ReactElement => {
  const { labels } = useAppKit();
  const navRef = useRef<HTMLElement>(null);
  const currentSection =
    sections.find((section) => section.id === current) ?? sections[0];

  const onNavKey = (event: KeyboardEvent<HTMLElement>): void => {
    const index = sections.findIndex((section) => section.id === current);
    let next = -1;
    if (event.key === "ArrowDown")
      next = Math.min(sections.length - 1, index + 1);
    else if (event.key === "ArrowUp") next = Math.max(0, index - 1);
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = sections.length - 1;
    const target = sections[next];
    if (target === undefined) return;
    event.preventDefault();
    onSelect(target.id);
    const nav = navRef.current as HTMLElement;
    [...nav.querySelectorAll<HTMLButtonElement>("[data-section]")]
      .find((button) => button.dataset.section === target.id)
      ?.focus();
  };

  return (
    <div className="hd-settings">
      <aside className="hd-settings__side">
        <nav
          ref={navRef}
          className="hd-settings__nav"
          aria-label={label ?? labels.settings.sections}
          onKeyDown={onNavKey}
        >
          {sections.map((section) => (
            <button
              key={section.id}
              type="button"
              data-section={section.id}
              data-tour={section.tourId}
              aria-current={section.id === current ? "page" : undefined}
              className="hd-settings__nav-item"
              onClick={() => onSelect(section.id)}
            >
              {section.icon !== undefined && (
                <span className="hd-settings__icon" aria-hidden="true">
                  {section.icon}
                </span>
              )}
              <span>{section.label}</span>
            </button>
          ))}
        </nav>
        {aside !== undefined && (
          <div className="hd-settings__aside">{aside}</div>
        )}
      </aside>
      <div
        className="hd-settings__content"
        role="region"
        aria-label={currentSection?.label}
      >
        <div className="hd-settings__inner">{children}</div>
      </div>
    </div>
  );
};

export type { SettingsLayoutProps, SettingsSection };
export { SettingsLayout };

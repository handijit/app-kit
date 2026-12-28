import {
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { ReactElement, ReactNode } from "react";

import { useAppKit } from "../provider/app-kit-provider";
import { OwnSettingsSectionsContext } from "../settings/own-sections";
import { SectionCard, useSectionSaves } from "../settings/section-card";
import type { SectionCardContent } from "../settings/section-card";
import { SettingsLayout } from "../settings/settings-layout";
import type { SettingsSection } from "../settings/settings-layout";
import {
  assertSettingsSection,
  SETTINGS_SECTION_IDS,
  SETTINGS_SECTION_NAMES,
} from "../settings/settings-sections";
import type { SettingsSectionId } from "../settings/settings-sections";
import { ShellBar, useInShell } from "../shell/shell-bar";
import { LeaveQuestion } from "../unsaved-work/leave-question";
import { TemplateHeader } from "./template-header";

/** How long a chosen card stays pinned in view while the cards above it load (3.1.4). */
const PIN_MS = 1500;

/** The company's section: the one whose name a sector may change ("Kurum bilgisi"). */
type CompanySection = { id: "company"; label?: string };
/** Any other section: app-kit writes its name. */
type NamedSection = {
  id: Exclude<SettingsSectionId, "company">;
  label?: undefined;
};

/** A section of the settings page with its content and its save (8.0: only the closed list's). */
type SettingsPageSection = (CompanySection | NamedSection) &
  Omit<SettingsSection<SettingsSectionId>, "id" | "label"> &
  SectionCardContent;

type SettingsPageProps = {
  /** Default `templates.settings.title`. */
  title?: string;
  /**
   * The sections the program has, in any order: they are shown in the closed list's
   * (`SETTINGS_SECTION_IDS`). Any other id throws. In `ProgramFrame` "Görünüm" is there by itself
   * (8.16).
   */
  sections: readonly SettingsPageSection[];
  /** The section shown. */
  current: SettingsSectionId;
  /** `replace` the route, so Back leaves Ayarlar. */
  onSelect: (id: SettingsSectionId) => void;
  /** Under the section list: the version, an update button. */
  aside?: ReactNode;
  /** The sentence of a passive "Kaydet": nothing changed yet. */
  nothingToSave?: string;
  testId?: string;
};

/** The sections in the closed list's order, each under its name; one outside the list throws. */
const namedSections = (
  sections: readonly SettingsPageSection[]
): (SettingsPageSection & { label: string })[] => {
  for (const section of sections) assertSettingsSection(section.id);
  return SETTINGS_SECTION_IDS.flatMap((id) =>
    sections
      .filter((section) => section.id === id)
      .map((section) => ({
        ...section,
        label:
          section.id === "company" && section.label !== undefined
            ? section.label
            : SETTINGS_SECTION_NAMES[id],
      }))
  ) as (SettingsPageSection & { label: string })[];
};

/** How far under the pane's top a section's card begins to be the one read (px). */
const READING_LINE = 96;

/**
 * The section on screen: the last one whose card begins above the reading line, which stands near
 * the pane's top and walks down to its bottom over the pane's last screenful. The short sections at
 * the end never reach the top, and are chosen all the same.
 */
const sectionInView = (
  pane: HTMLElement,
  cards: readonly HTMLElement[]
): number => {
  const range = pane.scrollHeight - pane.clientHeight;
  const last = Math.min(range, pane.clientHeight);
  const left = range - pane.scrollTop;
  const walked = left >= last ? 0 : 1 - Math.max(left, 0) / last;
  const line =
    pane.getBoundingClientRect().top +
    READING_LINE +
    (pane.clientHeight - READING_LINE) * walked;
  return Math.max(
    cards.findLastIndex((card) => card.getBoundingClientRect().top <= line),
    0
  );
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
 * a section brings its card into view, and scrolling the cards marks the section read (8.17; only
 * the list's mark follows, `current` and the route stay). The sections come from a closed list (8.0). There are no feature switches (4.0): a program has a
 * module or it does not. Leaving with unsaved changes asks first.
 */
const SettingsPage = ({
  title,
  sections: given,
  current,
  onSelect,
  aside,
  nothingToSave,
  testId,
}: SettingsPageProps): ReactElement => {
  const { labels } = useAppKit();
  const words = labels.templates.settings;
  const own = useContext(OwnSettingsSectionsContext);
  const sections = namedSections([
    ...given,
    ...own.filter(({ id }) => given.every((section) => section.id !== id)),
  ]);
  const { saves, save } = useSectionSaves(sections);
  const isInShell = useInShell();
  // The section scrolled to, until another is chosen: the page's own, so a scroll never replaces the
  // route, asks about unsaved changes or draws the page anew.
  const [read, setRead] = useState<{
    from: SettingsSectionId;
    id: SettingsSectionId;
  } | null>(null);
  const shown = read?.from === current ? read.id : current;
  const cardId = (id: string): string => `hd-settings-${id}`;
  // The card the pane keeps in view while the cards above it still grow (their data loads after
  // the scroll, 3.1.4); the user's own scroll, or a quiet second, lets it go.
  const pinned = useRef<SettingsSectionId | null>(null);
  const release = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  /** Scrolls only the cards' pane to a card (2.1): `scrollIntoView` also scrolled the window. */
  const scrollToCard = (
    id: SettingsSectionId,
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
  const bringIntoView = (
    id: SettingsSectionId,
    behavior: ScrollBehavior
  ): void => {
    pinned.current = id;
    clearTimeout(release.current);
    release.current = setTimeout(() => {
      pinned.current = null;
    }, PIN_MS);
    scrollToCard(id, behavior);
  };
  // The list leads to the card: it is marked and its pane scrolls to it.
  const select = (id: SettingsSectionId): void => {
    setRead(null);
    onSelect(id);
    bringIntoView(id, "smooth");
  };
  // 3.1.3: opened on a section (a route, a program that draws the page anew per section), the
  // page shows that card, not the first one with the chosen one only marked.
  useLayoutEffect(() => {
    if (current !== sections[0]?.id) bringIntoView(current, "instant");
    // Only on opening; later choices scroll in `select`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // 3.1.4: a card above the chosen one that grows (Firma filled in after loading)
  // pushed the chosen card down the pane; while it is pinned, the pane follows it.
  const cardIds = sections.map((item) => item.id).join(" ");
  useEffect(() => {
    if (typeof ResizeObserver === "undefined") return undefined;
    const cards = sections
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
  // 8.17: the user's scroll marks the section on screen; the scroll of a choice (pinned) passes the
  // cards between without marking them.
  useEffect(() => {
    const cards = sections
      .map((item) => document.getElementById(cardId(item.id)))
      .filter((card): card is HTMLElement => card !== null);
    const pane = cards[0] === undefined ? null : scrollingPane(cards[0]);
    if (pane === null) return undefined;
    const follow = (): void => {
      if (pinned.current !== null || pane.scrollHeight <= pane.clientHeight)
        return;
      const { id } = sections[
        sectionInView(pane, cards)
      ] as (typeof sections)[number];
      setRead((now) =>
        now?.id === id && now.from === current ? now : { from: current, id }
      );
    };
    pane.addEventListener("scroll", follow, { passive: true });
    return () => pane.removeEventListener("scroll", follow);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cardIds, current]);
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
        sections={sections}
        current={shown}
        onSelect={select}
        aside={aside}
      >
        {sections.map((section) => (
          <SectionCard
            key={section.id}
            {...section}
            saves={saves}
            cardId={cardId(section.id)}
            nothingToSave={nothingToSave}
          />
        ))}
      </SettingsLayout>
      <LeaveQuestion
        isDirty={sections.some((section) => section.isDirty === true)}
        save={save}
      />
    </section>
  );
};

export type { SettingsPageProps, SettingsPageSection };
export { SettingsPage };

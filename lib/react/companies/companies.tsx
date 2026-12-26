import { createFormat } from "@handijitcom/app-kit";
import {
  Badge,
  Button,
  Menu,
  PromptDialog,
  UISize,
  UIVariant,
} from "@handijitcom/ui";
import type { MenuItem } from "@handijitcom/ui";
import { useId, useMemo, useState } from "react";
import type { ReactElement } from "react";
import { Building, ChevronDown } from "react-bootstrap-icons";

import { useAppKit } from "../provider/app-kit-provider";
import { WriteButton } from "../read-only/write-button";
import { askBeforeLosingWork } from "../unsaved-work/unsaved-work";

/** A company file of the installation (`@handijitcom/data`'s `CompanyEntry`). */
type CompanyItem = {
  id: string;
  name: string;
  /** The data contract's instant text; null when never opened. */
  lastOpenedAt: string | null;
  /** When it was archived; null when it is in use. */
  archivedAt: string | null;
};

type CompanyPickerProps = {
  companies: readonly CompanyItem[];
  /** The open company's id. */
  currentId: string;
  /**
   * Opens another company (main closes the data process and opens the other file, data contract
   * §6.4). Asked first when a screen holds unsaved changes.
   */
  onSwitch: (id: string) => void;
  /** Opens Settings › Companies. */
  onManage?: () => void;
  /** Starts a new company (opens Settings › Companies or asks its name). */
  onCreate?: () => void;
  /**
   * Why a new company cannot be made (one company per installation until the multi-company key,
   * data contract §6.1); the item is then disabled with this as its label's tail.
   */
  createBlockedReason?: string;
};

const recency = (company: CompanyItem): string => company.lastOpenedAt ?? "";

const byRecent = (a: CompanyItem, b: CompanyItem): number =>
  recency(b).localeCompare(recency(a));

/**
 * The top bar's company picker: the open company's name, a menu of the others (most recently
 * opened first; archived ones hidden), a new company and Settings › Companies. With one company
 * and nothing to manage it is only the name.
 */
const CompanyPicker = ({
  companies,
  currentId,
  onSwitch,
  onManage,
  onCreate,
  createBlockedReason,
}: CompanyPickerProps): ReactElement => {
  const { labels } = useAppKit();
  const words = labels.companies;
  const current = companies.find((company) => company.id === currentId);
  const others = companies
    .filter(
      (company) => company.id !== currentId && company.archivedAt === null
    )
    .sort(byRecent);
  const items: MenuItem[] = [
    ...others.map((company) => ({
      id: company.id,
      label: company.name,
      onSelect: () => {
        askBeforeLosingWork(() => {
          onSwitch(company.id);
        });
      },
    })),
    ...(onCreate === undefined
      ? []
      : [
          {
            id: "company:create",
            label:
              createBlockedReason === undefined
                ? words.create
                : `${words.create} — ${createBlockedReason}`,
            isDisabled: createBlockedReason !== undefined,
            onSelect: onCreate,
          },
        ]),
    ...(onManage === undefined
      ? []
      : [{ id: "company:manage", label: words.manage, onSelect: onManage }]),
  ];
  const name = current?.name ?? "";
  if (items.length === 0)
    return (
      <span
        className="hd-company-picker"
        aria-label={`${words.picker}: ${name}`}
      >
        <Building aria-hidden="true" />
        <span className="hd-company-picker__name">{name}</span>
      </span>
    );
  return (
    <Menu
      label={words.picker}
      items={items}
      trigger={
        <button
          type="button"
          className="hd-company-picker hd-company-picker--button"
          aria-label={`${words.picker}: ${name}`}
        >
          <Building aria-hidden="true" />
          <span className="hd-company-picker__name">{name}</span>
          <ChevronDown aria-hidden="true" />
        </button>
      }
    />
  );
};

type CompaniesSettingsProps = {
  /** Every company, archived ones too. */
  companies: readonly CompanyItem[];
  currentId: string;
  onSwitch: (id: string) => void;
  /** Makes a company of that name (`createCompanyRegistry().create` and `initCompany`). */
  onCreate: (name: string) => void | Promise<void>;
  onRename: (id: string, name: string) => void | Promise<void>;
  onArchive: (id: string) => void | Promise<void>;
  onUnarchive: (id: string) => void | Promise<void>;
  /** Why a new company cannot be made now; the button is then disabled and says it. */
  createBlockedReason?: string;
};

type Prompt = { kind: "create" } | { kind: "rename"; company: CompanyItem };

/**
 * Settings › Companies: every company file with its last opening, a new one, a rename, archiving
 * (the open company cannot be archived) and a switch. The data (`companies.json`, one folder per
 * company) is `@handijitcom/data`'s company register; this is its screen.
 */
const CompaniesSettings = ({
  companies,
  currentId,
  onSwitch,
  onCreate,
  onRename,
  onArchive,
  onUnarchive,
  createBlockedReason,
}: CompaniesSettingsProps): ReactElement => {
  const { labels, locale } = useAppKit();
  const words = labels.companies;
  const titleId = useId();
  const format = useMemo(() => createFormat({ locale }), [locale]);
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const sorted = [...companies].sort(
    (a, b) =>
      Number(a.archivedAt !== null) - Number(b.archivedAt !== null) ||
      byRecent(a, b)
  );
  return (
    <section className="hd-companies" aria-labelledby={titleId}>
      <header className="hd-companies__header">
        <div>
          <h2 id={titleId} className="hd-companies__title">
            {words.title}
          </h2>
          <p className="hd-companies__description">{words.description}</p>
        </div>
        <Button
          type="button"
          variant={UIVariant.PRIMARY}
          size={UISize.SMALL}
          disabled={createBlockedReason !== undefined}
          title={createBlockedReason}
          onClick={() => {
            setPrompt({ kind: "create" });
          }}
        >
          {words.create}
        </Button>
      </header>
      {createBlockedReason !== undefined && (
        <p className="hd-companies__note">{createBlockedReason}</p>
      )}
      {sorted.length === 0 ? (
        <p className="hd-companies__note">{words.empty}</p>
      ) : (
        <ul className="hd-companies__list">
          {sorted.map((company) => {
            const isCurrent = company.id === currentId;
            const isArchived = company.archivedAt !== null;
            return (
              <li key={company.id} className="hd-companies__row">
                <div className="hd-companies__name">
                  <strong>{company.name}</strong>
                  {isCurrent && <Badge tone="info">{words.current}</Badge>}
                  {isArchived && <Badge tone="neutral">{words.archived}</Badge>}
                  <span className="hd-companies__meta">
                    {company.lastOpenedAt === null
                      ? words.neverOpened
                      : words.lastOpened(
                          format.formatDay(company.lastOpenedAt)
                        )}
                  </span>
                </div>
                <div className="hd-companies__actions">
                  {!isCurrent && !isArchived && (
                    <Button
                      type="button"
                      variant={UIVariant.SECONDARY}
                      size={UISize.SMALL}
                      onClick={() => {
                        askBeforeLosingWork(() => {
                          onSwitch(company.id);
                        });
                      }}
                    >
                      {words.open}
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant={UIVariant.GHOST}
                    size={UISize.SMALL}
                    onClick={() => {
                      setPrompt({ kind: "rename", company });
                    }}
                  >
                    {words.rename}
                  </Button>
                  {isArchived ? (
                    <WriteButton
                      isWrite={false}
                      type="button"
                      variant={UIVariant.GHOST}
                      size={UISize.SMALL}
                      onClick={() => onUnarchive(company.id)}
                    >
                      {words.unarchive}
                    </WriteButton>
                  ) : (
                    <WriteButton
                      isWrite={false}
                      type="button"
                      variant={UIVariant.GHOST}
                      size={UISize.SMALL}
                      disabled={isCurrent}
                      title={isCurrent ? words.currentCannotArchive : undefined}
                      onClick={() => onArchive(company.id)}
                    >
                      {words.archive}
                    </WriteButton>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <PromptDialog
        isOpen={prompt !== null}
        onClose={() => {
          setPrompt(null);
        }}
        title={
          prompt?.kind === "rename" ? words.renameTitle : words.createTitle
        }
        label={words.name}
        defaultValue={prompt?.kind === "rename" ? prompt.company.name : ""}
        isRequired
        maxLength={120}
        onSubmit={async (name) => {
          if (prompt?.kind === "rename")
            await onRename(prompt.company.id, name);
          else await onCreate(name);
          setPrompt(null);
        }}
      />
    </section>
  );
};

export type { CompaniesSettingsProps, CompanyItem, CompanyPickerProps };
export { CompaniesSettings, CompanyPicker };

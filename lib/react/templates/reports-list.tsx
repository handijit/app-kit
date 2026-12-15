import { EmptyState } from "@handijitcom/ui";
import { useId } from "react";
import type { ReactElement, ReactNode } from "react";
import { BarChartLine, ChevronRight } from "react-bootstrap-icons";

import { useAppKit } from "../provider/app-kit-provider";
import { ShellBar, useInShell } from "../shell/shell-bar";
import { TemplateHeader } from "./template-header";

/** A report as the list shows it: a name and one sentence, never a code. */
type ReportEntry = {
  id: string;
  /** "Yaklaşan bakımlar", never "R10 · …". */
  title: string;
  /** What it answers, in one sentence. */
  description: string;
  /** Its picture on the cobalt tile (a bootstrap icon); default a chart. */
  icon?: ReactNode;
  /** Opens the report (its filter, table and Yazdır / PDF / Excel). */
  onOpen: () => void;
};

/** Reports of one subject ("Satış", "Stok"). */
type ReportGroup = {
  id: string;
  title: string;
  reports: readonly ReportEntry[];
};

type ReportsListProps = {
  /** Default `templates.reports.title`. */
  title?: string;
  groups: readonly ReportGroup[];
  testId?: string;
};

/** One subject's card: its heading and its reports (4.1, R2: nothing on the ground). */
const ReportGroupSection = ({
  group,
}: {
  group: ReportGroup;
}): ReactElement => {
  const headingId = useId();
  return (
    <section className="hd-card hd-reports__group" aria-labelledby={headingId}>
      <h2 id={headingId} className="hd-card__title hd-reports__group-title">
        {group.title}
      </h2>
      <ul className="hd-reports__list">
        {group.reports.map((report) => (
          <li key={report.id}>
            <button
              type="button"
              className="hd-reports__item"
              onClick={report.onOpen}
            >
              <span className="hd-reports__icon" aria-hidden="true">
                {report.icon ?? <BarChartLine />}
              </span>
              <span className="hd-reports__text">
                <span className="hd-reports__name">{report.title}</span>
                <span className="hd-reports__description">
                  {report.description}
                </span>
              </span>
              <ChevronRight
                className="hd-reports__chevron"
                aria-hidden="true"
              />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
};

/**
 * The reports list (TASARIM §3): reports grouped by subject, each a name and one sentence; no
 * codes and no stack of coloured buttons. A report opens on its own page.
 */
const ReportsList = ({
  title,
  groups,
  testId,
}: ReportsListProps): ReactElement => {
  const { labels } = useAppKit();
  const words = labels.templates.reports;
  const filled = groups.filter((group) => group.reports.length > 0);
  const isInShell = useInShell();
  return (
    <section className="hd-tpl hd-tpl--reports" data-testid={testId}>
      {/* 2.0 (the approved canvas): the page's name is the top bar's title inside `AppShell`. */}
      {isInShell ? (
        <ShellBar title={title ?? words.title} />
      ) : (
        <TemplateHeader title={title ?? words.title} />
      )}
      {filled.length === 0 ? (
        <div className="hd-card">
          <EmptyState title={words.empty} />
        </div>
      ) : (
        <div className="hd-reports">
          {filled.map((group) => (
            <ReportGroupSection key={group.id} group={group} />
          ))}
        </div>
      )}
    </section>
  );
};

export type { ReportEntry, ReportGroup, ReportsListProps };
export { ReportsList };

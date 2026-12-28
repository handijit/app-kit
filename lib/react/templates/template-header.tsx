import type { ReactElement, ReactNode } from "react";

import { usePageTabTitle } from "../navigation/use-tab-state";

type TemplateHeaderProps = {
  /** The page's title (2.0, the approved canvas: Archivo 28/700, the page's `h1`). */
  title: ReactNode;
  /** One line under the title. */
  subtitle?: ReactNode;
  /** The title row's right end: the page's secondary actions ("Excel'e aktar"). */
  actions?: ReactNode;
};

/** The title row of a page. */
const TemplateHeader = ({
  title,
  subtitle,
  actions,
}: TemplateHeaderProps): ReactElement => {
  usePageTabTitle(title);
  return (
    <header className="hd-tpl__head">
      <div className="hd-tpl__titles">
        <h1 className="hd-tpl__title">{title}</h1>
        {subtitle !== undefined && (
          <p className="hd-tpl__subtitle">{subtitle}</p>
        )}
      </div>
      {actions !== undefined && (
        <div className="hd-tpl__actions">{actions}</div>
      )}
    </header>
  );
};

export type { TemplateHeaderProps };
export { TemplateHeader };

import type { ReactElement, ReactNode } from "react";

type TemplateHeaderProps = {
  /** The page's title (TASARIM §6: 28px, the title-2 role). */
  title: ReactNode;
  /** One line under the title. */
  subtitle?: ReactNode;
  /** The right end: the page's one primary action, last. */
  actions?: ReactNode;
};

/** The title row every template starts with. */
const TemplateHeader = ({
  title,
  subtitle,
  actions,
}: TemplateHeaderProps): ReactElement => (
  <header className="hd-tpl__head">
    <div className="hd-tpl__titles">
      <h2 className="hd-tpl__title">{title}</h2>
      {subtitle !== undefined && <p className="hd-tpl__subtitle">{subtitle}</p>}
    </div>
    {actions !== undefined && <div className="hd-tpl__actions">{actions}</div>}
  </header>
);

export type { TemplateHeaderProps };
export { TemplateHeader };

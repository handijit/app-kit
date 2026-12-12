import type { ReactElement, ReactNode } from "react";

type SettingsBlockProps = {
  /** Free content: a status block, a notice. */
  children: ReactNode;
};

/** Free content inside a group, padded like a row. */
const SettingsBlock = ({ children }: SettingsBlockProps): ReactElement => (
  <div className="hd-settings-block">{children}</div>
);

export type { SettingsBlockProps };
export { SettingsBlock };

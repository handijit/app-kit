import type { ReactElement, ReactNode } from "react";

type SettingsRowProps = {
  /** What the setting is. */
  label: ReactNode;
  /** One line about it, under the label. */
  hint?: ReactNode;
  /** The control on the right: a switch, a button, a value. */
  children?: ReactNode;
};

/** One setting: what it is on the left, the control on the right. */
const SettingsRow = ({
  label,
  hint,
  children,
}: SettingsRowProps): ReactElement => (
  <div className="hd-settings-row">
    <div className="hd-settings-row__text">
      <div className="hd-settings-row__label">{label}</div>
      {hint !== undefined && (
        <div className="hd-settings-row__hint">{hint}</div>
      )}
    </div>
    {children !== undefined && (
      <div className="hd-settings-row__control">{children}</div>
    )}
  </div>
);

export type { SettingsRowProps };
export { SettingsRow };

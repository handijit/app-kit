import { useId } from "react";
import type { ReactElement, ReactNode } from "react";

type SettingsGroupProps = {
  /** The group's heading. */
  title: string;
  /** Its rows (`SettingsRow`, `SettingsBlock`). */
  children: ReactNode;
};

/** A titled box of settings rows, the way macOS System Settings groups them. */
const SettingsGroup = ({
  title,
  children,
}: SettingsGroupProps): ReactElement => {
  const id = useId();
  return (
    <section className="hd-settings-group" aria-labelledby={id}>
      <h2 id={id} className="hd-settings-group__title">
        {title}
      </h2>
      <div className="hd-settings-group__box">{children}</div>
    </section>
  );
};

export type { SettingsGroupProps };
export { SettingsGroup };

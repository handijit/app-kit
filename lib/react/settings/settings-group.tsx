import { useId } from "react";
import type { ReactElement, ReactNode } from "react";

type SettingsGroupProps = {
  /** The group's heading; none for a section's only group, which the section already names (7.2). */
  title?: string;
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
    <section
      className="hd-settings-group"
      {...(title === undefined ? {} : { "aria-labelledby": id })}
    >
      {title !== undefined && (
        <h2 id={id} className="hd-settings-group__title">
          {title}
        </h2>
      )}
      <div className="hd-settings-group__box">{children}</div>
    </section>
  );
};

export type { SettingsGroupProps };
export { SettingsGroup };

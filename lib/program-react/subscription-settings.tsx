import type { ProgramTrialLine } from "@handijitcom/app-kit";
import { SubscriptionStatus } from "@handijitcom/subscription/react";
import { FormGrid, FormGridItem, ReadOnlyValue } from "@handijitcom/ui";
import { useEffect, useState } from "react";
import type { ReactElement } from "react";

import { useProgramClient } from "./program-context";

/** The settings section the trial's "Abone ol" opens (3.1): Ayarlar > Abonelik. */
const SUBSCRIPTION_SECTION = "subscription";

/**
 * Ayarlar > Abonelik, the same in every program (3.1, as `BackupSettings`): the licence's state,
 * the plans with their prices and their purchase, the renewal (`@handijitcom/subscription`'s
 * status, embedded in the section's card), and during a trial each counter's use. Give it as the
 * section `SUBSCRIPTION_SECTION` of `SettingsPage`; `ProgramFrame`'s "Abone ol" opens it.
 */
const SubscriptionSettings = (): ReactElement => {
  const client = useProgramClient();
  const [usage, setUsage] = useState<readonly ProgramTrialLine[]>([]);
  useEffect(() => {
    let isCurrent = true;
    client.trial().then(
      (lines) => {
        if (isCurrent) setUsage(lines);
      },
      () => undefined
    );
    return () => {
      isCurrent = false;
    };
  }, [client]);
  return (
    <FormGrid>
      <FormGridItem span={12}>
        <SubscriptionStatus isEmbedded />
      </FormGridItem>
      {usage.map((line) => (
        <FormGridItem key={line.key} span={4}>
          <ReadOnlyValue
            label={`Denemede ${line.label}`}
            value={`${String(line.used)} / ${String(line.max)}`}
          />
        </FormGridItem>
      ))}
    </FormGrid>
  );
};

export { SUBSCRIPTION_SECTION, SubscriptionSettings };

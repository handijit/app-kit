import { Skeleton } from "@handijitcom/ui";
import { useContext, useEffect, useState } from "react";
import type { ReactElement } from "react";

import { CompanyLogoField } from "@handijitcom/app-kit/react";
import { RestoreContext, useProgramClient } from "./program-context";

/**
 * engine-kit 1.10's company logo channels (`LOGO_CHANNELS.logo`, `.saveLogo`), named here: a
 * program's page bundle need not carry engine-kit (a test holds the two lists the same).
 */
const LOGO_CHANNELS = Object.freeze({
  logo: "core.company.logo",
  saveLogo: "core.company.logo.save",
} as const);

/**
 * Ayarlar › Firma's logo over the company's channels (4.4, ORTAK §15; engine-kit 1.10's
 * `LOGO_CHANNELS.logo` and `saveLogo`): the same in every program. Put it in the Firma section;
 * the logo is shown on printouts only.
 */
const CompanyLogoSettings = ({ testId }: { testId?: string }): ReactElement => {
  const client = useProgramClient();
  const { round } = useContext(RestoreContext);
  const [logo, setLogo] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    let isCurrent = true;
    void client
      .run<string | null>(LOGO_CHANNELS.logo)
      .catch(() => null)
      .then((value) => {
        if (isCurrent) setLogo(value);
      });
    return () => {
      isCurrent = false;
    };
  }, [client, round]);
  if (logo === undefined) return <Skeleton height={40} />;
  return (
    <CompanyLogoField
      value={logo}
      onChange={async (next) => {
        setLogo(
          await client.run<string | null>(LOGO_CHANNELS.saveLogo, {
            logo: next,
          })
        );
      }}
      {...(testId === undefined ? {} : { testId })}
    />
  );
};

export { CompanyLogoSettings, LOGO_CHANNELS };

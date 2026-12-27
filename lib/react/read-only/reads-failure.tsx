import { Alert, Button, UISize, UIVariant } from "@handijitcom/ui";
import type { ReactElement } from "react";

import { useAppKit } from "../provider/app-kit-provider";
import type { ReadsLock } from "./reads";

/** What a form's failed reads say, with the way to read them again; drawn when one failed. */
const ReadsFailure = ({
  failures,
  retry,
}: Pick<ReadsLock, "failures" | "retry">): ReactElement => {
  const { states } = useAppKit().labels;
  return (
    <Alert
      tone="danger"
      variant="inline"
      action={
        <Button
          type="button"
          variant={UIVariant.SECONDARY}
          size={UISize.SMALL}
          onClick={retry}
        >
          {states.retry}
        </Button>
      }
    >
      {failures.join(" ")}
    </Alert>
  );
};

export { ReadsFailure };

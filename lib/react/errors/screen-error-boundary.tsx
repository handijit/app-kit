import { Button, EmptyState, UIVariant } from "@handijitcom/ui";
import { Component } from "react";
import type { ErrorInfo, ReactNode } from "react";
import { ExclamationTriangle } from "react-bootstrap-icons";

import { AppKitContext } from "../provider/app-kit-provider";
import type { AppKit } from "../provider/app-kit-provider";

type ScreenErrorBoundaryProps = {
  /** The screen. */
  children: ReactNode;
  /** Where the error goes: the main log (`log.error` of `@handijitcom/electron/renderer`). */
  onError?: (error: Error, componentStack: string) => void;
  /** The button's work. Default: reload the window. */
  onReload?: () => void;
  /** What is on screen (the route): another one after an error draws the screen again. */
  resetKey?: unknown;
};

type State = { hasFailed: boolean };

/**
 * What a render error leaves behind instead of a blank window: "Bir şeyler ters gitti" and a
 * button that reloads. `resetKey` is the screen's identity: the menu opens the next one clean.
 * `ProgramFrame` draws it around every screen of a program. React offers error boundaries only as
 * classes.
 */
class ScreenErrorBoundary extends Component<ScreenErrorBoundaryProps, State> {
  static override contextType = AppKitContext;
  declare context: AppKit;

  override state: State = { hasFailed: false };

  static getDerivedStateFromError(): State {
    return { hasFailed: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    this.props.onError?.(error, info.componentStack ?? "");
  }

  override componentDidUpdate(before: ScreenErrorBoundaryProps): void {
    if (this.state.hasFailed && before.resetKey !== this.props.resetKey)
      this.setState({ hasFailed: false });
  }

  override render(): ReactNode {
    if (!this.state.hasFailed) return this.props.children;
    const words = this.context.labels.errors;
    const reload =
      this.props.onReload ??
      (() => {
        window.location.reload();
      });
    return (
      <EmptyState
        tone="error"
        icon={<ExclamationTriangle aria-hidden />}
        title={words.screenTitle}
        description={words.screenDescription}
        action={
          <Button type="button" variant={UIVariant.PRIMARY} onClick={reload}>
            {words.reload}
          </Button>
        }
      />
    );
  }
}

export type { ScreenErrorBoundaryProps };
export { ScreenErrorBoundary };

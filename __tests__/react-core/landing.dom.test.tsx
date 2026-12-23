import { act, fireEvent, render, screen } from "@testing-library/react";
import { expect, test } from "vitest";

import { NavigationProvider, useLanding, useNavigation } from "../../lib/react";

type Route = { view: string; id?: string };

/** The save each test ends when it likes. */
const setup = (how?: "navigate" | "replace") => {
  let finish = (): void => undefined;
  const saved = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const Form = () => {
    const land = useLanding<Route>();
    const save = async (): Promise<void> => {
      await saved;
      land({ view: "record", id: "1" }, how);
    };
    return <button onClick={() => void save()}>Kaydet</button>;
  };
  const Program = () => {
    const { route, navigate, back } = useNavigation<Route>();
    return (
      <>
        <p data-testid="route">{route.view}</p>
        <button onClick={() => navigate({ view: "reports" })}>Raporlar</button>
        <button onClick={() => navigate({ view: "form" })}>Yeni</button>
        <button onClick={back}>Geri</button>
        {route.view === "form" ? <Form /> : null}
      </>
    );
  };
  render(
    <NavigationProvider<Route> initial={{ view: "home" }}>
      <Program />
    </NavigationProvider>
  );
  const press = (name: string): void => {
    fireEvent.click(screen.getByRole("button", { name }));
  };
  press("Yeni");
  press("Kaydet");
  return {
    press,
    end: () =>
      act(async () => {
        finish();
        await saved;
      }),
    route: () => screen.getByTestId("route").textContent,
  };
};

test("should open what a save made for whoever waited for it, over the form or in its place", async () => {
  const over = setup();
  await over.end();
  expect(over.route()).toBe("record");
  over.press("Geri");
  expect(over.route()).toBe("form");
});

test("should put it in the form's place when asked", async () => {
  const instead = setup("replace");
  await instead.end();
  expect(instead.route()).toBe("record");
  instead.press("Geri");
  expect(instead.route()).toBe("home");
});

test.each([undefined, "replace"] as const)(
  "should leave whoever opened another page where they are (%s)",
  async (how) => {
    const { press, end, route } = setup(how);
    press("Raporlar");
    await end();
    expect(route()).toBe("reports");
    press("Geri");
    expect(route()).toBe("form");
  }
);

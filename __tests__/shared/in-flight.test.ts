import { afterEach, describe, expect, test, vi } from "vitest";

import { createInFlight } from "../../lib/index";

afterEach(() => vi.useRealTimers());

const late = () => {
  let answer: (value: string) => void = () => undefined;
  let lose: (cause: Error) => void = () => undefined;
  const request = new Promise<string>((resolve, reject) => {
    answer = resolve;
    lose = reject;
  });
  return { request, answer, lose };
};

describe("createInFlight", () => {
  test("should be busy until every request is answered or lost, and give each back", async () => {
    const requests = createInFlight();
    expect(requests.isBusy()).toBe(false);
    const [one, two] = [late(), late()];
    const given = requests.track(one.request);
    const lost = requests.track(two.request);
    expect(given).toBe(one.request);
    one.answer("yazıldı");
    await expect(given).resolves.toBe("yazıldı");
    expect(requests.isBusy()).toBe(true);
    two.lose(new Error("koptu"));
    await expect(lost).rejects.toThrow("koptu");
    await vi.waitFor(() => expect(requests.isBusy()).toBe(false));
  });

  test("should settle once a request and the one that follows it are over", async () => {
    vi.useFakeTimers();
    const requests = createInFlight();
    const settled = vi.fn();
    const [one, two] = [late(), late()];
    void requests.track(one.request).then(() => requests.track(two.request));
    void requests.settled().then(settled);
    await vi.advanceTimersByTimeAsync(500);
    one.answer("");
    await vi.advanceTimersByTimeAsync(500);
    expect(settled).not.toHaveBeenCalled();
    two.answer("");
    await vi.advanceTimersByTimeAsync(100);
    expect(settled).toHaveBeenCalledTimes(1);
  });

  test("should not wait for ever for an answer that never comes", async () => {
    vi.useFakeTimers();
    const requests = createInFlight({ pauseMs: 10, limitMs: 100 });
    const settled = vi.fn();
    void requests.track(late().request);
    void requests.settled().then(settled);
    await vi.advanceTimersByTimeAsync(90);
    expect(settled).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(20);
    expect(settled).toHaveBeenCalled();
  });
});

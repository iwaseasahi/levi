import "@testing-library/jest-dom/vitest";
import { act, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { DirectAudienceDisplay } from "./direct-audience-display";

const selection = {
  book: "GEN",
  chapter: 1,
  startVerse: 1,
  endVerse: 2,
  language: "ja" as const,
};
function item(text: string, book = "GEN", verse = 1) {
  return {
    location: { book, chapter: 1, verse },
    texts: { japanese: { bookName: book, text, translation: "JSS3" } },
  };
}
const status = (code: number) => new Response(null, { status: code });
const search = (text: string) => Response.json({ items: [item(text)] });
async function start() {
  vi.useFakeTimers();
  const fetcher = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(search("original"));
  vi.stubGlobal("fetch", fetcher);
  vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
  render(<DirectAudienceDisplay selection={selection} />);
  await tick(0);
  expect(screen.getByText("original")).toBeVisible();
  return fetcher;
}
async function tick(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}
async function online() {
  await act(async () => {
    window.dispatchEvent(new Event("online"));
  });
}
async function next() {
  await act(async () => {
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown" }));
  });
}
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("keeps the navigated verse through repeated failures and resumes without refetching", async () => {
  const fetcher = await start();
  fetcher
    .mockResolvedValueOnce(Response.json({ item: item("moved", "EXO", 0) }))
    .mockRejectedValueOnce(new TypeError("offline"))
    .mockResolvedValueOnce(status(503))
    .mockResolvedValueOnce(status(204))
    .mockResolvedValueOnce(Response.json({ item: item("next", "EXO", 1) }));
  await next();
  const verse = screen.getByText("moved");
  await tick(30_000);
  expect(verse).toBeVisible();
  await next();
  expect(fetcher).toHaveBeenCalledTimes(3);
  await tick(5_000);
  expect(verse).toBeVisible();
  expect(screen.queryByRole("alert")).toBeNull();
  await tick(5_000);
  expect(verse).toBeVisible();
  await next();
  expect(screen.getByText("next")).toBeVisible();
  expect(fetcher.mock.calls.slice(2).map(([url]) => String(url))).toEqual([
    "/api/church/session",
    "/api/church/session",
    "/api/church/session",
    "/api/scripture/navigate?book=EXO&chapter=1&direction=next&language=ja&verse=0",
  ]);
  await tick(5_000);
  expect(fetcher).toHaveBeenCalledTimes(6);
});

it.each([401, 403, 200, 404])(
  "stops after an unexpected or denied session response (%i)",
  async (code) => {
    const fetcher = await start();
    fetcher
      .mockResolvedValueOnce(status(503))
      .mockResolvedValueOnce(status(code));
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(screen.getByText("original")).toBeVisible();
    await online();
    await online();
    await tick(60_000);
    expect(screen.getByRole("alert")).toHaveTextContent("表示を終了");
    expect(screen.queryByText("original")).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(3);
  },
);

it("ignores late navigation and queued commands from before the interruption", async () => {
  const fetcher = await start();
  const pending = Promise.withResolvers<Response>();
  fetcher
    .mockReturnValueOnce(pending.promise)
    .mockResolvedValueOnce(status(503))
    .mockResolvedValueOnce(status(204));
  await next();
  await next();
  await tick(35_000);
  await act(async () => {
    pending.resolve(Response.json({ item: item("late") }));
  });
  expect(screen.getByText("original")).toBeVisible();
  expect(fetcher).toHaveBeenCalledTimes(4);
});

it("coalesces overlapping checks and invalidates an in-flight recovery on pagehide", async () => {
  const fetcher = await start();
  const pending = Promise.withResolvers<Response>();
  fetcher
    .mockResolvedValueOnce(status(503))
    .mockReturnValueOnce(pending.promise);
  await tick(35_000);
  await online();
  await act(async () => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
  expect(fetcher).toHaveBeenCalledTimes(3);
  await act(async () => {
    window.dispatchEvent(new Event("pagehide"));
  });
  await act(async () => {
    pending.resolve(status(204));
  });
  await tick(30_000);
  expect(screen.getByRole("alert")).toHaveTextContent("表示を終了");
  expect(fetcher).toHaveBeenCalledTimes(3);
});

it("keeps denial terminal when a previous move is denied during a recovery check", async () => {
  const fetcher = await start();
  const move = Promise.withResolvers<Response>();
  const check = Promise.withResolvers<Response>();
  fetcher
    .mockReturnValueOnce(move.promise)
    .mockResolvedValueOnce(status(503))
    .mockReturnValueOnce(check.promise);
  await next();
  await tick(35_000);
  expect(screen.getByText("original")).toBeVisible();
  await act(async () => {
    move.resolve(status(401));
  });
  await act(async () => {
    check.resolve(status(204));
  });
  await online();
  await next();
  expect(screen.queryByText("original")).toBeNull();
  expect(screen.getByRole("alert")).toHaveTextContent("表示を終了");
  expect(fetcher).toHaveBeenCalledTimes(4);
});

import { expect, test } from "./scripture-fixture";
import {
  loginToScripture,
  openGenesisAudience,
  selectGenesis,
} from "./scripture-helpers";

test("a reused projector follows its new controller and rejects the previous connection", async ({
  context,
  page,
  scriptureAccount,
}) => {
  await loginToScripture(context, page, scriptureAccount);
  const audience = await openGenesisAudience(context, page);
  await expect(
    page.getByRole("button", { name: "次の御言葉へ" }),
  ).toBeEnabled();
  const originalHash = new URL(audience.url()).hash;
  await page.evaluate(() => {
    Reflect.set(window, "syntheticProjector", window.open("", "projector"));
  });
  // Same coordinates plus a new generation is a fragment-only navigation.
  await page.getByRole("button", { name: "空白⇔表示を切り替え" }).click();
  await expect(audience.getByRole("main", { name: "空白投影" })).toBeVisible();
  await page.getByRole("button", { name: "Open", exact: true }).click();
  await expect.poll(() => new URL(audience.url()).hash).not.toBe(originalHash);
  await expect(
    audience.getByText("初めに、神が天と地を創造した。"),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "次の御言葉へ" }),
  ).toBeEnabled();
  expect(context.pages()).toHaveLength(2);

  const opened = context.waitForEvent("page");
  await page.evaluate(() => {
    window.open("/scripture", "synthetic-second-controller");
  });
  const second = await opened;
  await selectGenesis(second, { startVerse: "2", endVerse: "2" });
  await second.getByRole("button", { name: "Open", exact: true }).click();
  await expect(
    audience.getByRole("heading", { name: "創世記 / GEN 1:2" }),
  ).toBeVisible();
  await expect(
    second.getByRole("button", { name: "次の御言葉へ" }),
  ).toBeEnabled();
  expect(context.pages()).toHaveLength(3);
  // Even a manually posted old-generation command cannot affect the reused tab.
  await page.evaluate((oldGeneration) => {
    const target = Reflect.get(window, "syntheticProjector") as Window;
    target.postMessage(
      {
        schema: "levi.direct-audience",
        version: 2,
        type: "CONTROL",
        kind: "scripture",
        generation: oldGeneration,
        instance: oldGeneration,
        sequence: 999,
        command: { action: "toggle-blank" },
      },
      location.origin,
    );
  }, originalHash.slice(6));
  await expect(
    audience.getByRole("heading", { name: "創世記 / GEN 1:2" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "次の御言葉へ" })).toBeDisabled(
    { timeout: 8_000 },
  );
  await second.getByRole("button", { name: "前の御言葉へ" }).click();
  await expect(
    audience.getByRole("heading", { name: "創世記 / GEN 1:1" }),
  ).toBeVisible();
  await audience.reload();
  await expect(
    second.getByRole("button", { name: "次の御言葉へ" }),
  ).toBeEnabled();
  await second.getByRole("button", { name: "空白⇔表示を切り替え" }).click();
  await expect(audience.getByRole("main", { name: "空白投影" })).toBeVisible();
});

test("keeps the displayed verse or manual blank until session checks recover without Open", async ({
  context,
  page,
  pageErrorGuard,
  scriptureAccount,
}) => {
  await loginToScripture(context, page, scriptureAccount);
  const audience = await openGenesisAudience(context, page, { endVerse: "1" });
  const next = page.getByRole("button", { name: "次の御言葉へ" });
  const blank = page.getByRole("button", { name: "空白⇔表示を切り替え" });
  const reconnecting = page
    .getByRole("status")
    .filter({ hasText: "再接続後に操作を再開できます" });
  const heading = audience.getByRole("heading", { name: "創世記 / GEN 1:2" });
  const surface = audience.getByRole("main", { name: "空白投影" });
  await next.click();
  await expect(heading).toBeVisible();
  await page.getByRole("button", { name: "文字を大きく" }).click();
  const scale = page.getByRole("status", { name: "現在の文字サイズ" });
  await expect(scale).toHaveText("110%");
  const initialUrl = audience.url();
  pageErrorGuard.allowConsoleError(
    "Failed to load resource: net::ERR_INTERNET_DISCONNECTED",
  );
  await audience.bringToFront();
  for (const hidden of [false, true]) {
    if (hidden) {
      await blank.click();
      await expect(surface).toBeVisible();
    }
    const projection = audience.getByRole("main");
    const before = await projection.innerText();
    await audience.route("**/api/church/session", (route) =>
      route.abort("internetdisconnected"),
    );
    await audience.evaluate(() =>
      document.dispatchEvent(new Event("visibilitychange")),
    );
    await expect(reconnecting).toBeVisible();
    await expect(next).toBeDisabled();
    await expect(hidden ? surface : heading).toBeVisible();
    await expect(projection.getByRole("alert")).toHaveCount(0);
    await expect(projection).toHaveText(before, { useInnerText: true });
    await audience.unroute("**/api/church/session");
    await audience.evaluate(() => window.dispatchEvent(new Event("online")));
    await expect(next).toBeEnabled();
    await expect(reconnecting).toHaveCount(0);
    await expect(hidden ? surface : heading).toBeVisible();
    await expect(projection).toHaveText(before, { useInnerText: true });
    await expect(scale).toHaveText("110%");
    await expect(audience).toHaveURL(initialUrl);
  }
  await blank.click();
  await expect(heading).toBeVisible();
  await next.click();
  await expect(
    audience.getByRole("heading", { name: "創世記 / GEN 1:3" }),
  ).toBeVisible();
});

import { expect, test } from "@playwright/test";
import {
  createGame,
  joinGame,
  judgeRound,
  newPlayer,
  playCards,
} from "./helpers";

test("three people play a round and all reach the final scores", async ({
  browser,
}) => {
  test.setTimeout(60_000);
  const host = await newPlayer(browser);
  const ann = await newPlayer(browser);
  const bob = await newPlayer(browser);
  const everyone = [host, ann, bob];

  const url = await createGame(host, "Host");
  await joinGame(ann, url, "Ann");
  await joinGame(bob, url, "Bob");
  await host.getByRole("button", { name: "Start game" }).click();
  for (const page of everyone) await expect(page).toHaveURL(/round\/1$/);

  // The host sits first, so they judge first.
  await playCards(ann);
  await expect(host.getByText("Waiting for Bob")).toBeVisible();
  await playCards(bob);
  await judgeRound(host);

  const banners = await Promise.all(
    [ann, bob].map((page) =>
      page
        .getByRole("button", { name: /you won this round/i })
        .waitFor({ timeout: 4000 })
        .then(
          () => 1,
          () => 0,
        ),
    ),
  );
  expect(banners.reduce((sum, seen) => sum + seen, 0)).toBe(1);

  await host.getByRole("button", { name: "Next round" }).click();
  for (const page of everyone) await expect(page).toHaveURL(/round\/2$/);

  await host.getByRole("button", { name: "Game menu" }).click();
  await host.getByRole("button", { name: "End game" }).click();
  await host.getByRole("button", { name: "End for everyone" }).click();
  for (const page of everyone) {
    await expect(page).toHaveURL(/game-over$/);
    await expect(page.getByRole("heading", { name: /wins$/ })).toBeVisible();
  }
});

test.describe("on a phone", () => {
  // Real phone emulation: anything too wide makes the page pan, and taps miss.
  test.use({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });

  test("one person can play with bots", async ({ page }) => {
    test.setTimeout(60_000);
    await createGame(page, "Solo");
    await page.getByRole("button", { name: "Add a bot" }).click();
    await expect(page.getByText("2 players")).toBeVisible();
    await page.getByRole("button", { name: "Add a bot" }).click();
    await page.getByRole("button", { name: "Start game" }).click();

    await judgeRound(page);
    expect(await page.evaluate(() => window.innerWidth)).toBe(390);
    await page.getByRole("button", { name: "Next round" }).click();
    await expect(page).toHaveURL(/round\/2$/);

    // Now a bot judges, with nobody pressing anything.
    await playCards(page);
    await expect(page.getByText("Winner", { exact: true })).toBeVisible({
      timeout: 25_000,
    });
  });
});

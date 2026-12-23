import { expect, test } from "@playwright/test";
import {
  answers,
  createGame,
  hand,
  joinGame,
  judgeRound,
  newPlayer,
  playCards,
  raised,
  swipe,
  turnOverAll,
} from "./helpers";

test("three people play, gamble, confess, and go again", async ({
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
  await host.getByRole("button", { name: "It was me" }).click();
  await expect(ann.getByText("Host, apparently.")).toBeVisible();
  await host.getByRole("button", { name: "Start game" }).click();
  for (const page of everyone) await expect(page).toHaveURL(/round\/1$/);

  // Not knowing a card costs you your dignity.
  const unknown = (await raised(ann).getAttribute("aria-label")) ?? "";
  await ann.getByRole("button", { name: "Change your hand" }).click();
  await ann.getByRole("button", { name: "Confess and swap it" }).click();
  await expect(bob.getByText("Ann doesn't know what this")).toContainText(
    unknown,
  );
  await expect(hand(ann).getByRole("button")).toHaveCount(10);

  // With a mouse, pointing at a card is enough to raise it.
  const first = hand(ann).getByRole("button").first();
  await first.hover({ position: { x: 50, y: 120 } });
  await expect(first).toHaveAttribute("aria-current", "true");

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
  await host.getByRole("button", { name: "End game now" }).click();
  await host.getByRole("button", { name: "End for everyone" }).click();
  for (const page of everyone) {
    await expect(page).toHaveURL(/game-over$/);
    await expect(page.getByRole("heading", { name: /wins$/ })).toBeVisible();
  }

  // One tap brings the whole table along.
  await bob.getByRole("button", { name: "Play again" }).click();
  for (const page of everyone) {
    await expect(page.getByText("3 players")).toBeVisible();
  }
  await expect(bob.getByRole("button", { name: "Start game" })).toBeEnabled();
});

test("gambles a point on a second card", async ({ browser }) => {
  test.setTimeout(60_000);
  const host = await newPlayer(browser);
  const ann = await newPlayer(browser);
  const bob = await newPlayer(browser);
  const url = await createGame(host, "Host");
  await joinGame(ann, url, "Ann");
  await joinGame(bob, url, "Bob");
  await host.getByRole("button", { name: "Start game" }).click();

  // Whoever isn't the next Czar needs a point, and a Pick 1 to spend it on.
  const gamble = bob.getByRole("button", { name: "Gamble a point" });
  const table = [host, ann, bob];
  for (let round = 0; round < 6; round++) {
    const czar = table[round % 3];
    const others = table.filter((page) => page !== czar);
    if (czar !== bob) {
      await expect(hand(bob)).toBeVisible();
      await raised(bob).click();
      const takeBack = bob.getByRole("button", { name: /^Take back/ });
      await expect(takeBack).toBeVisible();
      if (await gamble.isVisible()) break;
      await takeBack.click();
    }
    for (const page of others) await playCards(page);
    if (czar === bob) await judgeRound(bob);
    else {
      await turnOverAll(czar);
      const bobs = await answers(bob)
        .getByRole("button")
        .filter({ hasText: "Yours" })
        .getAttribute("aria-label");
      const card = answers(czar).getByRole("button", {
        name: bobs ?? "",
        exact: true,
      });
      // Focus follows the keyboard, so land on it with an arrow key.
      const all = await answers(czar).getByRole("button").all();
      await all[0].focus();
      await czar.keyboard.press("ArrowLeft");
      if ((await all[0].getAttribute("aria-label")) !== bobs) {
        await czar.keyboard.press("ArrowRight");
      }
      await expect(card).toHaveAttribute("aria-current", "true");
      await czar.getByRole("button", { name: "Pick this one" }).click();
    }
    await czar.getByRole("button", { name: /next round/i }).click();
    await expect(bob).toHaveURL(new RegExp(`round/${round + 2}$`));
  }

  await gamble.click();
  await expect(bob.getByText("Click 1 more card")).toBeVisible();
  await raised(bob).click();
  await bob.getByRole("button", { name: "Gamble both" }).click();
  await expect(hand(bob).getByRole("button")).toHaveCount(8);
});

test("the table votes when God Is Dead, and Rando plays along", async ({
  browser,
}) => {
  test.setTimeout(60_000);
  const host = await newPlayer(browser);
  const ann = await newPlayer(browser);
  const bob = await newPlayer(browser);
  const everyone = [host, ann, bob];
  const url = await createGame(host, "Host", {
    on: ["God Is Dead", "Rando Cardrissian"],
  });
  await joinGame(ann, url, "Ann");
  await joinGame(bob, url, "Bob");
  await expect(host.getByText("Who pooped most recently?")).toBeHidden();
  await host.getByRole("button", { name: "Start game" }).click();

  for (const page of everyone) await playCards(page);
  await turnOverAll(ann);
  await expect(answers(ann).getByRole("button")).toHaveCount(4);

  for (const page of everyone) {
    const vote = page.getByRole("button", { name: "Vote for this" });
    await expect(answers(page).getByTestId("answer")).toHaveCount(4);
    await expect(async () => {
      // If yours is the one held up, step to a neighbour.
      if (!(await vote.isVisible())) {
        await answers(page).getByRole("button").nth(1).focus();
        await page.keyboard.press("ArrowLeft");
      }
      await vote.click({ timeout: 1000 });
    }).toPass();
  }
  await expect(
    host.getByText(/wins the round with|win the round/),
  ).toBeVisible();
  await host.getByRole("button", { name: "Next round" }).click();
  await expect(bob).toHaveURL(/round\/2$/);
});

test.describe("on a phone", () => {
  // Real phone emulation: anything too wide makes the page pan, and taps miss.
  test.use({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });

  test("one person plays with bots, by swiping", async ({ page }) => {
    test.setTimeout(60_000);
    await createGame(page, "Solo");
    await page.getByRole("button", { name: "Add a bot" }).click();
    await expect(page.getByText("2 players")).toBeVisible();
    await page.getByRole("button", { name: "Add a bot" }).click();
    await page.getByRole("button", { name: "Start game" }).click();

    await expect(page.getByText("Swipe up to turn it over")).toBeVisible({
      timeout: 15_000,
    });
    for (let up = 1; up <= 2; up++) {
      await swipe(page, 0, -200);
      await expect(answers(page).getByTestId("answer")).toHaveCount(up);
    }
    await expect(page.getByText("Swipe up the funniest")).toBeVisible();
    await swipe(page, 0, -200);
    await expect(page.getByText("Winner", { exact: true })).toBeVisible();
    expect(await page.evaluate(() => window.innerWidth)).toBe(390);
    await page.getByRole("button", { name: "Next round" }).click();
    await expect(page).toHaveURL(/round\/2$/);

    // Sideways looks through the hand; a small nudge up plays nothing.
    await expect(hand(page).getByRole("button")).toHaveCount(10);
    const before = await raised(page).getAttribute("aria-label");
    await expect(async () => {
      // The first try can land while the screens are still crossfading.
      await swipe(page, -90, 0);
      await expect(raised(page)).not.toHaveAccessibleName(before ?? "", {
        timeout: 1000,
      });
    }).toPass();
    await swipe(page, 0, -15);
    await expect(hand(page).getByRole("button")).toHaveCount(10);

    const play = page.getByRole("button", { name: "Hand it over" });
    for (let i = 1; i <= 3 && !(await play.isVisible()); i++) {
      await swipe(page, 0, -200);
      await expect(hand(page).getByRole("button")).toHaveCount(10 - i);
    }
    await page
      .getByRole("button", { name: /^Take back/ })
      .last()
      .click();
    await expect(play).toBeHidden();
    await swipe(page, 0, -200);
    await play.click();

    // Now a bot is the Czar, with nobody pressing anything.
    await expect(page.getByText("Winner", { exact: true })).toBeVisible({
      timeout: 25_000,
    });
  });
});

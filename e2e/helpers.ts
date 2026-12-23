import { type Browser, expect, type Page } from "@playwright/test";

/** A page with its own storage, so it counts as a separate player. */
export async function newPlayer(browser: Browser) {
  return await (await browser.newContext()).newPage();
}

export async function createGame(page: Page, name: string) {
  await page.goto("/new-game");
  await page.getByLabel("Your name").fill(name);
  await page.getByRole("button", { name: /^select all/i }).click();
  await page.getByRole("button", { name: "Create game" }).click();
  await expect(page.getByText("Game code")).toBeVisible();
  return page.url();
}

export async function joinGame(page: Page, gameUrl: string, name: string) {
  await page.goto(gameUrl);
  await page.getByLabel("Your name").fill(name);
  await page.getByRole("button", { name: "Join game" }).click();
  await expect(page.getByText(/you're in/i)).toBeVisible();
}

/** Picks as many cards as the black card asks for, and plays them. */
export async function playCards(page: Page) {
  const play = page.getByRole("button", { name: /^play (card|\d cards)$/i });
  const cards = page.getByRole("list", { name: "Your hand" });
  for (let index = 0; !(await play.isEnabled()); index++) {
    await cards.getByRole("button").nth(index).click();
  }
  await play.click();
  await expect(cards).toBeHidden();
}

/** Turns every card over, then crowns the first answer. */
export async function judgeRound(page: Page) {
  const reveal = page.getByRole("button", { name: "Turn over a card" });
  const pick = page.getByRole("button", { name: "Pick as winner" });
  await expect(reveal).toBeVisible({ timeout: 15_000 });
  while (!(await pick.isVisible())) {
    const hidden = await page.getByRole("status").textContent();
    await reveal.click();
    await expect(page.getByRole("status")).not.toHaveText(hidden ?? "");
  }
  const answers = page.getByRole("list", { name: "Answers" });
  await answers.getByRole("button").first().click();
  await pick.click();
  await expect(page.getByText("Winner", { exact: true })).toBeVisible();
}

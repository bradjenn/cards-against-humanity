import { type Browser, expect, type Page } from "@playwright/test";

/** A page with its own storage, so it counts as a separate player. */
export async function newPlayer(browser: Browser) {
  return await (await browser.newContext()).newPage();
}

export async function createGame(
  page: Page,
  name: string,
  {
    on = [],
    off = [],
    videoCall = false,
  }: { on?: string[]; off?: string[]; videoCall?: boolean } = {},
) {
  await page.goto("/new-game");
  await page.getByLabel("Your name").fill(name);
  if (videoCall) await page.getByText("On a video call").click();
  for (const rule of on) await page.getByRole("switch", { name: rule }).check();
  for (const rule of off) {
    await page.getByRole("switch", { name: rule }).uncheck();
  }
  // Only the starter pack exists on a fresh deployment.
  if ((await page.getByRole("checkbox", { checked: true }).count()) === 0) {
    await page.getByRole("checkbox").first().check();
  }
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

export const hand = (page: Page) =>
  page.getByRole("list", { name: "Your hand" });
export const answers = (page: Page) =>
  page.getByRole("list", { name: "Answers" });
/** The card held up above the others. */
export const raised = (page: Page) =>
  page.locator(".fan button[aria-current=true]");

/** Taps up as many cards as the black card asks for, and hands them over. */
export async function playCards(page: Page) {
  const play = page.getByRole("button", { name: /^(hand it over|play)$/i });
  await expect(hand(page)).toBeVisible();
  for (let i = 0; i < 3 && !(await play.isVisible()); i++) {
    const before = await hand(page).getByRole("button").count();
    await raised(page).click();
    await expect(hand(page).getByRole("button")).toHaveCount(before - 1);
  }
  await play.click();
  await expect(play).toBeHidden();
}

export async function turnOverAll(page: Page) {
  const reveal = page.getByRole("button", { name: "Turn over" });
  await expect(reveal).toBeVisible({ timeout: 15_000 });
  const total = await answers(page).getByRole("button").count();
  for (let up = 1; up <= total; up++) {
    await reveal.click();
    await expect(answers(page).getByTestId("answer")).toHaveCount(up);
    // It has to stay up long enough to read, not only flash past.
    await page.waitForTimeout(300);
    await expect(raised(page).getByTestId("answer")).toBeVisible({
      timeout: 1,
    });
  }
}

/** Turns every card over, then crowns whichever is raised. */
export async function judgeRound(page: Page) {
  await turnOverAll(page);
  await page.getByRole("button", { name: "Pick this one" }).click();
  await expect(page.getByText("Winner", { exact: true })).toBeVisible();
}

/** A real finger on the cards. Chromium only. */
export async function swipe(page: Page, dx: number, dy: number) {
  const box = await page.locator(".fan").boundingBox();
  if (!box) throw new Error("No cards to swipe");
  const x = box.x + box.width / 2;
  const y = box.y + 110;
  const touch = await page.context().newCDPSession(page);
  await touch.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x, y }],
  });
  for (let step = 1; step <= 8; step++) {
    await touch.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: x + (dx * step) / 8, y: y + (dy * step) / 8 }],
    });
    await page.waitForTimeout(12);
  }
  await touch.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await touch.detach();
}

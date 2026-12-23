import { expect, type Page, test } from "@playwright/test";
import { createGame, joinGame, newPlayer, playCards } from "./helpers";

test.use({
  permissions: ["camera", "microphone"],
  launchOptions: {
    args: [
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
    ],
  },
});

/** How many other people's cameras are really moving on this screen. */
const live = (page: Page) =>
  page.evaluate(async () => {
    const videos = [
      ...document.querySelectorAll<HTMLVideoElement>(".call-bar video"),
    ].slice(1);
    const before = videos.map((video) => video.currentTime);
    await new Promise((resolve) => setTimeout(resolve, 500));
    return videos.filter(
      (video, i) => video.videoWidth > 0 && video.currentTime > before[i],
    ).length;
  });
const seesPeople = (page: Page, count: number) =>
  expect.poll(() => live(page), { timeout: 20_000 }).toBe(count);

test("people see each other through a whole game and its rematch", async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const host = await newPlayer(browser);
  const ann = await newPlayer(browser);
  const bob = await newPlayer(browser);
  const everyone = [host, ann, bob];
  const url = await createGame(host, "Host", { videoCall: true });
  await joinGame(ann, url, "Ann");
  await joinGame(bob, url, "Bob");

  for (const page of everyone) {
    await page.getByRole("button", { name: "Join call" }).click();
  }
  for (const page of everyone) await seesPeople(page, 2);

  // The same connections carry on into the round.
  await host.getByRole("button", { name: "Start game" }).click();
  for (const page of everyone) await expect(page).toHaveURL(/round\/1$/);
  for (const page of everyone) expect(await live(page)).toBe(2);
  await playCards(ann);

  // A hidden camera shows an initial, not a black box.
  const placeholder = host.getByRole("img", { name: "Camera off" });
  await ann.getByRole("button", { name: "Hide my camera" }).click();
  await expect(placeholder).toHaveText("A");
  await ann.getByRole("button", { name: "Hide my camera" }).click();
  await expect(placeholder).toBeHidden();

  // Reloading drops you out, and joining again brings you back.
  await bob.reload();
  await bob.getByRole("button", { name: "Join call" }).click();
  for (const page of everyone) await seesPeople(page, 2);

  await bob.getByRole("button", { name: "Leave call" }).click();
  await seesPeople(ann, 1);
  await expect(bob.getByText("Host, Ann are in the call.")).toBeVisible();

  await host.getByRole("button", { name: "Game menu" }).click();
  await host.getByRole("button", { name: "End game now" }).click();
  await host.getByRole("button", { name: "End for everyone" }).click();
  await expect(ann).toHaveURL(/game-over$/);
  expect(await live(ann)).toBe(1);

  await host.getByRole("button", { name: "Play again" }).click();
  await expect(ann.getByText("3 players")).toBeVisible();
  await seesPeople(ann, 1);
  await seesPeople(host, 1);

  // Leaving the game turns the camera off.
  await ann.goto("/");
  await expect(ann.getByRole("region", { name: "Video call" })).toBeHidden();
});

test("a game in one room has no call", async ({ page }) => {
  await createGame(page, "Host");
  await expect(page.getByRole("button", { name: "Join call" })).toBeHidden();
});

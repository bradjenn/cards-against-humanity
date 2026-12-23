import { expect, test } from "@playwright/test";
import { createGame, joinGame, newPlayer } from "./helpers";

test.describe("Lobby", () => {
  test("joins by code, blocks taken names, and lets the host remove people", async ({
    browser,
  }) => {
    const host = await newPlayer(browser);
    const guest = await newPlayer(browser);
    await createGame(host, "Host");
    const code = await host
      .locator("p", { hasText: "Game code" })
      .locator("strong")
      .innerText();

    await guest.goto("/");
    await expect(async () => {
      await guest.getByLabel("Game code").fill(code.toLowerCase());
      await guest.getByRole("button", { name: "Join" }).click();
      await expect(guest.getByText("Join this game")).toBeVisible({
        timeout: 2000,
      });
    }).toPass();

    await guest.getByLabel("Your name").fill("host");
    await guest.getByRole("button", { name: "Join game" }).click();
    await expect(guest.getByRole("alert")).toContainText(
      "already has that name",
    );
    await guest.getByLabel("Your name").fill("Guest");
    await guest.getByRole("button", { name: "Join game" }).click();
    await expect(host.getByText("2 players")).toBeVisible();

    // A refresh keeps the seat.
    await guest.reload();
    await expect(guest.getByText(/you're in/i)).toBeVisible();

    await host.getByRole("button", { name: "Remove Guest" }).click();
    await expect(guest.getByText("Join this game")).toBeVisible();
  });

  test("needs three players, and bots count", async ({ page }) => {
    await createGame(page, "Host");
    const start = page.getByRole("button", { name: "Start game" });
    await expect(page.getByText(/2 more players needed/i)).toBeVisible();
    await expect(start).toBeDisabled();
    await page.getByRole("button", { name: "Add a bot" }).click();
    await expect(page.getByText(/1 more player needed/i)).toBeVisible();
    await page.getByRole("button", { name: "Add a bot" }).click();
    await expect(start).toBeEnabled();
  });

  test("copies the invite link", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    const url = await createGame(page, "Host");
    for (const name of ["Copy invite link", /copy the link/]) {
      await page.evaluate(() => navigator.clipboard.writeText(""));
      await page.getByRole("button", { name }).click();
      await expect(page.getByText("Link copied")).toBeVisible();
      await expect
        .poll(() => page.evaluate(() => navigator.clipboard.readText()))
        .toBe(url);
    }
  });

  test("deals in someone who joins late", async ({ browser }) => {
    const host = await newPlayer(browser);
    const url = await createGame(host, "Host");
    for (const name of ["Ann", "Bob"]) {
      await joinGame(await newPlayer(browser), url, name);
    }
    await host.getByRole("button", { name: "Start game" }).click();
    await expect(host).toHaveURL(/round\/1$/);

    const late = await newPlayer(browser);
    await late.goto(url);
    await late.getByLabel("Your name").fill("Late");
    await late.getByRole("button", { name: "Join game" }).click();
    await expect(
      late.getByRole("list", { name: "Your hand" }).getByRole("button"),
    ).toHaveCount(10);
  });
});

import { expect, test } from "@playwright/test";

test("goes from home to the stats and back", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Stats" }).click();
  await expect(page.getByRole("heading", { name: "Stats" })).toBeVisible();
  await page.getByRole("link", { name: "Home" }).click();
  await expect(page.getByRole("link", { name: "Stats" })).toBeVisible();
});

test("switches to light mode and remembers it", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  await expect(page.locator("html")).toHaveCSS(
    "background-color",
    "rgb(0, 0, 0)",
  );
  await page.getByRole("button", { name: "Light mode" }).click();
  await page.reload();
  await expect(page.getByRole("button", { name: "Dark mode" })).toBeVisible();
  await expect(page.locator("html")).toHaveCSS(
    "background-color",
    "rgb(255, 255, 255)",
  );
});

test.describe("New game", () => {
  test("goes from home to a lobby and remembers your name", async ({
    page,
  }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "Start a new game" }).click();
    await page.getByLabel("Your name").fill("Test Player");
    await page.getByRole("button", { name: "Create game" }).click();
    await expect(page.getByText("Test Player")).toBeVisible();

    await page.goto("/new-game");
    await expect(page.getByLabel("Your name")).toHaveValue("Test Player");
  });

  test("says what's missing", async ({ page }) => {
    await page.goto("/new-game");
    await page.getByRole("button", { name: "Create game" }).click();
    await expect(page.getByRole("alert")).toHaveText("Enter your name");

    await page.getByLabel("Your name").fill("Test Player");
    for (const box of await page.getByRole("checkbox", { checked: true }).all())
      await box.uncheck();
    await page.getByRole("button", { name: "Create game" }).click();
    await expect(page.getByRole("alert")).toHaveText("Pick at least one pack");
  });

  test("selects and clears every pack", async ({ page }) => {
    await page.goto("/new-game");
    await expect(page.getByRole("checkbox").first()).toBeVisible();
    const group = page.locator("fieldset").last();
    const total = await group.getByRole("checkbox").count();
    const checked = group.getByRole("checkbox", { checked: true });
    await group.getByRole("button", { name: /^select all/i }).click();
    await expect(checked).toHaveCount(total);
    await group.getByRole("button", { name: /^clear all/i }).click();
    await expect(checked).toHaveCount(0);
  });
});

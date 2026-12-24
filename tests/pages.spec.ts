import { expect, test } from "@playwright/test";
import { getMessages } from "../lib/i18n";
import { TestRoom } from "./helpers";

const LOCALES = ["en", "he", "ar", "es", "fr", "ja", "zh"] as const;

for (const locale of LOCALES) {
  test(`${locale}: homepage and example fit on phone and computer`, async ({ browser }) => {
    const t = getMessages(locale);
    const rtl = locale === "he" || locale === "ar";
    for (const viewport of [{ width: 375, height: 812 }, { width: 1280, height: 800 }]) {
      const context = await browser.newContext({ viewport, baseURL: "http://localhost:3012" });
      await context.addCookies([{ name: "bridge_locale", value: locale, url: "http://localhost:3012" }]);
      await context.addInitScript((l) => localStorage.setItem("bridge-marketing-locale", l), locale);
      const page = await context.newPage();
      const wide = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

      await page.goto("/");
      await expect(page.getByRole("heading", { level: 1 })).toContainText(t.hero.h1a);
      await expect(page.locator("html")).toHaveAttribute("dir", rtl ? "rtl" : "ltr");
      await expect(page.getByText(t.hero.free)).toBeVisible();
      await expect(page.getByRole("heading", { name: t.why.title })).toHaveCount(0);
      expect(await wide()).toBeLessThanOrEqual(0);
      await page.screenshot({ path: `test-results/shots/home-${locale}-${viewport.width}.png` });

      await page.getByRole("link", { name: t.hero.ctaExample }).click();
      await expect(page).toHaveURL(/\/demo$/);
      await expect(page.getByRole("heading", { name: t.demo.film.title })).toBeVisible();
      await expect(page.getByText(t.demo.film.himAi)).toBeVisible({ timeout: 25_000 });
      expect(await wide()).toBeLessThanOrEqual(0);
      await page.screenshot({ path: `test-results/shots/demo-${locale}-${viewport.width}.png` });
      await context.close();
    }
  });
}

for (const locale of ["he", "ar"] as const) {
  test(`${locale}: waiting, conversation, leaving and summary screens read right to left`, async ({ browser }) => {
    const t = getMessages(locale);
    const r = await TestRoom.create("Dan");
    await r.privateChat("Dan");
    const context = await browser.newContext({ viewport: { width: 375, height: 812 }, baseURL: "http://localhost:3012" });
    await context.addCookies([{ name: "bridge_locale", value: locale, url: "http://localhost:3012" }]);
    await context.addInitScript((l) => localStorage.setItem("bridge-marketing-locale", l), locale);
    const page = await context.newPage();
    // Open Dan's own seat in this browser, the way the site restores a saved one.
    await page.route("**/api/rooms/*/seat*", (route) => route.continue({ headers: { ...route.request().headers(), ...r.people.Dan.headers } }));
    await page.goto("/");
    await page.evaluate(
      ([room, id, token]) => localStorage.setItem(`bridge_v2_${room}`, JSON.stringify({ participantId: id, displayName: "Dan", token })),
      [r.id, r.people.Dan.id, r.people.Dan.headers["x-bridge-token"]]
    );
    const check = async (name: string) => {
      await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
      await page.screenshot({ path: `test-results/shots/${name}-${locale}.png`, fullPage: true });
    };
    await page.goto(`/room/${r.id}`);
    await expect(page.getByText(t.room.waiting.title)).toBeVisible();
    await check("waiting");
    await r.join("Maya");
    await r.privateChat("Maya");
    await page.getByRole("button", { name: t.room.readyForMediation.begin }).click();
    await expect(page.getByText(t.room.sharedSession.title)).toBeVisible();
    await r.waitForTurns("Dan", 1);
    await r.send("Dan", "one");
    await r.send("Maya", "two");
    await r.post("Maya", "end", { action: "agree" });
    await expect(page.getByRole("button", { name: t.room.end.agree })).toBeVisible();
    await check("conversation");
    await r.toAgreement();
    await page.reload();
    await expect(page.getByTestId("points")).toBeVisible();
    await expect(page.getByTestId("stage")).toHaveAttribute("data-stage", "5");
    await check("agreement");
    // Maya takes it back, otherwise leaving would complete the agreement to finish.
    await r.post("Maya", "end", { action: "decline" });
    await page.getByRole("button", { name: t.room.leave.button, exact: true }).click();
    await expect(page.getByText(t.room.leave.title)).toBeVisible();
    await check("left");
    await page.getByRole("button", { name: t.room.leave.comeBack, exact: true }).click();
    await expect(page.getByText(t.room.debrief.title).or(page.getByText(t.room.sharedSession.title))).toBeVisible();
  });
}

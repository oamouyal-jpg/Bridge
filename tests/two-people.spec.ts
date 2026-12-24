import { expect, test, type Page } from "@playwright/test";

/** Two separate browsers, from opening a room to the summary. */
async function finishPrivateChat(page: Page, mark: string) {
  const box = page.getByPlaceholder("Type or dictate your answer…");
  for (let i = 0; i < 4; i++) {
    await expect(box.or(page.getByTestId("waiting-room"))).toBeVisible();
    if (await page.getByTestId("waiting-room").isVisible()) return;
    await expect(box).toBeEnabled();
    await box.fill(`${mark} answer ${i}: we argued about the weekend and I want us to plan it together.`);
    await box.press("Enter");
    await expect(box).toBeHidden().catch(() => undefined);
  }
  await expect(page.getByTestId("waiting-room")).toBeVisible();
}

async function sendMessage(page: Page, text: string) {
  await page.getByLabel("Write or speak what you want to say…").fill(text);
  await page.getByRole("button", { name: "Preview my message" }).click();
  await expect(page.getByText("Here's what they'll see")).toBeVisible();
  await expect(page.getByText("Goal", { exact: false }).or(page.getByText("Heat", { exact: true }))).toHaveCount(0);
  await page.getByRole("button", { name: "Send this" }).click();
  await expect(page.getByText("Here's what they'll see")).toBeHidden();
}

test("create, invite, join, private chats, messages both ways, finish together, summary", async ({ browser }) => {
  test.setTimeout(120_000);
  const danContext = await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": "10.1.0.1" } });
  const mayaContext = await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": "10.1.0.2" } });
  const dan = await danContext.newPage();
  const maya = await mayaContext.newPage();

  await dan.goto("/create");
  await dan.getByLabel("Room title").fill("Our weekends");
  await dan.getByLabel("Your name").fill("Dan");
  await dan.getByRole("button", { name: "Create room" }).click();
  await finishPrivateChat(dan, "PRIVDANWEB");

  // Alone: a waiting screen with the invitation, and no way to start.
  await expect(dan.getByText("1 person hasn't joined yet")).toBeVisible();
  await expect(dan.getByRole("button", { name: "Begin mediation" })).toHaveCount(0);
  const whatsapp = decodeURIComponent((await dan.getByRole("link", { name: "WhatsApp" }).getAttribute("href"))!);
  expect(whatsapp).toContain("I want to understand you better, and this might help us talk. Would you try it with me?");
  const link = await dan.getByLabel("Join link").inputValue();
  expect(whatsapp).toContain(link);
  expect(decodeURIComponent((await dan.getByRole("link", { name: "Email", exact: true }).getAttribute("href"))!)).toContain(link);

  await maya.goto(link);
  await maya.getByLabel("Your name").fill("Maya");
  await maya.getByRole("button", { name: "Join room" }).click();
  await expect(maya.getByPlaceholder("Type or dictate your answer…")).toBeVisible();
  await expect(dan.getByTestId("waiting-room").getByText("In private chat")).toBeVisible();
  await expect(dan.getByRole("button", { name: "Begin mediation" })).toHaveCount(0);

  await finishPrivateChat(maya, "PRIVMAYAWEB");
  await expect(maya.getByRole("button", { name: "Begin mediation" })).toBeVisible();
  await dan.getByRole("button", { name: "Begin mediation" }).click();

  await expect(dan.getByText("You're in the shared chat")).toBeVisible();
  await expect(maya.getByText("You're in the shared chat")).toBeVisible();

  // The opening question is for Dan: each screen says so.
  await expect(dan.getByText("Bridge is asking you").first()).toBeVisible();
  await expect(maya.getByText("Bridge is asking Dan")).toBeVisible();
  await expect(maya.getByText("Bridge is asking you")).toHaveCount(0);

  await sendMessage(dan, "RAWDANWEB you never plan anything ACCOUNT IMPACT NEED IDEA");
  await expect(maya.getByText("I always miss our time together.").first()).toBeVisible();
  await expect(maya.getByText("Bridge is asking you").first()).toBeVisible();
  await expect(dan.getByText("Bridge is asking Maya")).toBeVisible();
  await sendMessage(maya, "RAWMAYAWEB you are always on your phone ACCOUNT IMPACT NEED IDEA");
  await expect(dan.getByText("I always miss our time together.")).toHaveCount(2);

  // Bridge leads them stage by stage until there is something to agree on.
  await expect(dan.getByText("Step 2 of 5")).toBeVisible();
  for (let i = 0; i < 12 && !(await dan.getByTestId("points").isVisible()); i++) {
    const turn = dan.getByText(/^Bridge is asking (you|Maya)$/).last();
    const forDan = (await turn.innerText()).includes("you");
    const count = await dan.getByText("I always miss our time together.").count();
    await sendMessage(forDan ? dan : maya, "MIRROR I hear that it was a hard week");
    await expect(dan.getByText("I always miss our time together.")).toHaveCount(count + 1);
    await expect(dan.getByText("Bridge is thinking about what to ask next…")).toBeHidden();
  }
  await expect(dan.getByText("Suggestions from Bridge.", { exact: false }).first()).toBeVisible();
  await expect(maya.getByTestId("point")).toHaveCount(2);
  for (const page of [dan, maya]) {
    for (let n = 0; n < 2; n++) {
      await page.getByTestId("point").nth(n).getByRole("button", { name: "Accept" }).click();
      await expect(page.getByTestId("point").nth(n).getByText("You accepted this")).toBeVisible();
    }
  }
  await expect(dan.getByTestId("point").getByText("Agreed", { exact: true })).toHaveCount(2);

  // One person can ask to finish; it ends only when the other agrees.
  await dan.getByRole("button", { name: "Finish", exact: true }).click();
  await dan.getByRole("button", { name: "Ask to finish" }).click();
  await expect(dan.getByText("You agreed to finish. Waiting for Maya.")).toBeVisible();
  await expect(maya.getByText("Dan would like to finish and see the summary. Do you agree?")).toBeVisible();
  expect(await maya.content()).not.toContain("PRIVDANWEB");
  expect(await maya.content()).not.toContain("RAWDANWEB");
  expect(await dan.content()).not.toContain("PRIVMAYAWEB");
  expect(await dan.content()).not.toContain("RAWMAYAWEB");
  await maya.getByRole("button", { name: "Agree and finish" }).click();

  for (const page of [dan, maya]) {
    await expect(page.getByText("What you agreed")).toBeVisible();
    await expect(page.getByText("Dan cooks dinner on Mondays", { exact: false }).first()).toBeVisible();
    await expect(page.getByText("Did each point happen?")).toBeVisible();
    await expect(page.getByText("This is not a legal document.", { exact: false })).toBeVisible();
  }

  // Check-in: one of them says it didn't happen and opens it again for both.
  await dan.getByTestId("point-checks").getByRole("radio", { name: "No", exact: true }).first().click();
  expect(await maya.content()).not.toContain("Talk about it again");
  await dan.getByRole("button", { name: "Talk about it again" }).click();
  await expect(dan.getByTestId("points")).toBeVisible();
  await maya.reload();
  await expect(maya.getByText("You're looking at this again", { exact: false }).first()).toBeVisible();
});

import { openMatters } from "../lib/summary-service";
import { expect, test } from "@playwright/test";
import { checkAddressing } from "../lib/addressing";
import { isMoney, keepAmounts } from "../lib/amounts";
import { getMessages } from "../lib/i18n";
import { inviteShareMessage } from "../lib/share-links";

const LOCALES = ["en", "he", "ar", "es", "fr", "ja", "zh"] as const;

function flat(o: object, path = ""): Record<string, string> {
  return Object.fromEntries(Object.entries(o).flatMap(([k, v]) => (typeof v === "string" ? [[path + k, v]] : Object.entries(flat(v, `${path}${k}.`)))));
}

test("every language has every text, with the same placeholders", () => {
  const en = flat(getMessages("en"));
  const marks = (s: string) => [...new Set(s.match(/\{\w+\}/g) ?? [])].sort().join();
  for (const l of LOCALES) {
    const other = flat(getMessages(l));
    expect(Object.keys(other).sort()).toEqual(Object.keys(en).sort());
    for (const k of Object.keys(en)) {
      if (k !== "why.body") expect(other[k].trim(), `${l} ${k}`).not.toBe("");
      expect(marks(other[k]), `${l} ${k}`).toBe(marks(en[k]));
    }
  }
});

test("homepage, sharing and invitation never mention paying", () => {
  const paid = /\bpaid\b|\bpay\b|de pago|payant|بمقابل|مدفوع|בתשלום|有料|付费/i;
  for (const l of LOCALES) {
    const t = getMessages(l);
    expect(JSON.stringify([t.hero, t.features, t.share, t.footer, t.nav]), l).not.toMatch(paid);
    const msg = inviteShareMessage({ origin: "https://x.test", joinUrl: "https://x.test/join?code=ABC123", inviteCode: "ABC123", text: t.share.invite });
    expect(msg.startsWith(t.share.invite.hello)).toBe(true);
    expect(msg).toContain("https://x.test/join?code=ABC123");
    expect(msg).not.toMatch(/\{\w+\}/);
  }
});

test("amounts keep the writer's own form", () => {
  expect(keepAmounts("you owe me 4000", "You owe me $4,000.")).toEqual({ text: "You owe me 4000.", added: [] });
  expect(keepAmounts("אתה חייב לי 4000 שקל", "אתה חייב לי 4,000 ש\"ח").text).toBe("אתה חייב לי 4000 שקל");
  expect(keepAmounts("it was €50", "It was €50.").text).toBe("It was €50.");
  expect(keepAmounts("a lot of money", "It cost 200.").added).toEqual(["200"]);
});

test("ready-made questions pass Bridge's own rule about names, in every language", () => {
  const people = [{ id: "a", name: "Dan" }, { id: "b", name: "Maya" }];
  for (const l of LOCALES) {
    const g = getMessages(l).guide;
    for (const s of [g.askAccount, g.askImpact, g.askNeed, g.askIdea, g.askReact, g.askSpecific, g.askLoop, g.askSlow, g.askOpenPoint]) {
      const text = s.replace("{name}", "Maya").replace("{other}", "Dan");
      expect(checkAddressing({ text, addressedTo: "Maya", people, mayAskEveryone: false }), `${l}: ${text}`).toEqual({ ok: true, askedId: "b" });
    }
  }
});

test("a sum nobody named never gets into an agreement, but a time can be suggested", () => {
  const added = (t: string) => keepAmounts("we ask first for anything over a certain amount", t).added.some(isMoney);
  expect(added("Omar texts Lena about any expense over 5000")).toBe(true);
  expect(added("They talk every Sunday at 6 pm for 30 minutes")).toBe(false);
});

test("the summary's open items were really raised, and a regular meeting settles nothing by itself", () => {
  const said = "You invited your parents for Christmas.\nI can do the dishes on Monday.";
  const points = [{ agreed: true }, { agreed: true }, { agreed: false }];
  const matter = (quote: string, settledBy: number | null) => ({ quote, settledBy, matter: `${quote} ${settledBy}` });
  const open = openMatters(
    { talkPoints: [1], matters: [matter("invited your parents", 1), matter("the dishes", 2), matter("the dishes", 3), matter("the visit in May", null)] },
    said,
    points
  );
  expect(open).toEqual(["invited your parents 1", "the dishes 3"]);
});

// A stand-in for the AI: fixed, predictable answers, and it keeps every
// request so the tests can prove what the AI was (and wasn't) told.
import http from "node:http";

const log = [];

function reply(sys, user) {
  const names = (user.match(/^People: (.+?) \(room type/m)?.[1] ?? "").split(", ").filter(Boolean);

  if (/^You are Bridge, the guide/.test(sys)) {
    const step = user.split("YOUR STEP: ")[1] ?? "";
    const next = names.filter((n) => step.includes(n)).sort((a, b) => step.indexOf(a) - step.indexOf(b))[0];
    const last = names.find((n) => n !== next);
    if (!next) return { message: "It is fine to stop here today." };
    if (/^Offer exactly 2 or 3/.test(step)) return { message: `${next}, these are only suggestions. Which could work?`, options: ["Cook together on Monday", "Take turns with the phone"] };
    // Asks "the other person" while naming the writer: must never be shown.
    if (/WRONGPERSON/.test(user)) return { message: `${last}, can the other person share what happened?` };
    // Says one name, asks another: the words people read decide.
    if (/MIXEDUP/.test(user)) return { message: `${last}, what happened on Saturday?` };
    return { message: `${next}, what is one thing you could do this week?` };
  }
  // Reads the capital words the tests put in messages.
  if (/^You read a guided conversation/.test(sys)) {
    const all = (user.match(/^People: (.+)$/m)?.[1] ?? "").split(", ");
    const lines = user.split("\n").filter((l) => l.startsWith("- "));
    const now = lines.filter((l) => !l.startsWith("- [Bridge")).at(-1) ?? "";
    const has = (w) => now.includes(w);
    const said = (n, w) => (lines.some((l) => l.startsWith(`- ${n}: `) && l.includes(w)) ? w : "");
    return {
      people: Object.fromEntries(all.map((n) => [n, { account: said(n, "ACCOUNT"), impact: said(n, "IMPACT"), need: said(n, "NEED"), idea: said(n, "IDEA") }])),
      mirrors: has("MIRROR"), corrects: has("CORRECTS"), repeats: has("REPEAT"), heat: has("HOT") ? 3 : 0, vague: has("VAGUE"), proposes: has("IDEA"), accepts: has("ACCEPTS"),
      backTo: 0, wantsPause: false, flowing: false, professional: false,
      unsafe: has("FEAR") ? now.slice(2).split(":")[0] : "", unsafeQuote: has("FEAR") ? "FEAR" : "",
    };
  }
  if (/^You write down what people/.test(sys)) {
    return { points: /No points yet/.test(user) ? [{ text: "Dan cooks dinner on Mondays, starting this week", ifSlips: "They pick another evening" }, { text: "Maya books dinner for two every Friday" }] : [] };
  }
  if (/^Someone changed one point/.test(sys)) return { hostile: /idiot/.test(user), vague: /nicer/.test(user) };
  if (/conflict intake guide/.test(sys)) return { message: "That sounds tiring. What would a good outcome look like?", enough_information: true };
  if (/conflict-pattern analyzer/.test(sys)) {
    const mark = user.match(/PRIV\w+/)?.[0] ?? "";
    return { presentingComplaint: `${mark} complaint`, emotionalState: { primary: "hurt", secondary: mark, intensity: 5 }, coreNeeds: [`${mark} need`], dominantFears: [`${mark} fear`], triggers: [mark], communicationRisks: [mark], summary: `${mark} summary` };
  }
  if (/safety moderation layer/.test(sys)) return { safeToMediate: !/UNSAFEWORDS/.test(user), category: "none", writerAtRisk: /AFRAIDWORDS/.test(user), atRiskWords: "AFRAIDWORDS", userMessage: "Please pause." };
  if (/^You are an AI mediator/.test(sys)) {
    const amount = /4000/.test(user) ? " It cost $4000." : "";
    const marker = (user.match(/\b(WRONGPERSON|MIXEDUP|ACCOUNT|IMPACT|NEED|IDEA|MIRROR|CORRECTS|REPEAT|HOT|VAGUE|ACCEPTS|FEAR)\b/g) ?? []).join(" ");
    return { mediatedMessage: `I always miss our time together.${amount} ${marker}`.trim(), detectedIntent: "READING intent", escalationRisk: /BOILING/.test(user) ? 9 : 3, analysis: { feelings: ["READING"], needs: ["READING"], fears: ["READING"], intent: "READING", intensity: 3 } };
  }
  if (/private writing coach/.test(sys)) {
    return { hasConcern: true, severity: 3, flags: [
      { type: "absolute_language", quote: "always", title: "A big word", body: "Always is hard to answer." },
      { type: "blame_heavy", quote: "you idiot", title: "Name calling", body: "This was in the draft only." },
    ] };
  }
  if (/session debrief/.test(sys)) return { agreed: ["INVENTED agreement"], talkPoints: [], matters: [{ quote: user.match(/^- [^:\n]+: (.+)$/m)?.[1], matter: "Who does the dishes", settledBy: null }, { quote: "INVENTED quote nobody said", matter: "INVENTED matter", settledBy: null }], whatEachSideNeeds: ["Time together"], coreStruggle: "Not enough time", misunderstandings: ["Silence was not anger"], bestNextStep: "Book Friday" };
  if (/^Someone in a guided conversation/.test(sys)) return { quote: user.match(/PRIV\w+ first answer/)?.[0] ?? "", matters: user.match(/PRIV\w+ second answer/)?.[0] ?? "" };
  return {
    cards: [{ title: "Note", body: "A private note", type: "goal" }], level: "low", score: 5, signals: [], underneath: "a", likelyNeed: "b", suggestion: "c",
    title: "t", steps: ["s"], exampleMessage: "e", guidance: ["g"], draft: "Reworded draft", summary: "s", whatToSay: ["q"], whatToAvoid: [], triggersToWatch: [], toneGuidance: "n",
  };
}

http
  .createServer((req, res) => {
    let body = "";
    req.on("data", (d) => (body += d));
    req.on("end", () => {
      res.setHeader("content-type", "application/json");
      if (req.url === "/log") return res.end(JSON.stringify(log));
      const messages = JSON.parse(body || "{}").messages ?? [];
      const [sys = "", user = ""] = messages.map((m) => m.content);
      log.push({ sys, user });
      res.end(JSON.stringify({ id: "x", object: "chat.completion", choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: JSON.stringify(reply(sys, user)) } }] }));
    });
  })
  .listen(Number(process.argv[2]));

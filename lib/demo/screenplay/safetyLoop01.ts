import type { ScreenplayManifest } from "./types";

/**
 * Flagship demo (~75s). The pattern: she can only lower her guard when she feels
 * safe; he tries to create that safety by agreeing to everything, loses himself,
 * goes quiet — and his silence is exactly what makes her feel unsafe.
 *
 * Shows what only Bridge does: private sessions that surface the hidden layer,
 * naming the loop, rewording a raw draft before it lands, and ending on one
 * concrete agreement.
 */
export const safetyLoop01: ScreenplayManifest = {
  id: "safety_loop_01",
  title: "The safety loop",
  category: "romantic",
  durationSeconds: 75,
  autoplay: true,
  steps: [
    {
      type: "screenTitle",
      id: "title",
      durationMs: 3400,
      title: "She can only lower her guard when she feels safe.",
      subtitle: "He can only make her feel safe by disappearing.",
    },

    // — Daniel, alone with Bridge —
    { type: "privateSessionStart", id: "a_start", durationMs: 1000, participant: "him", label: "Daniel · private session" },
    {
      type: "userMessage",
      id: "a_1",
      durationMs: 3600,
      participant: "him",
      message: "Whatever she needs, I do. I agree before she finishes the sentence. I don't even know what I want anymore.",
    },
    {
      type: "aiMessage",
      id: "a_ai_1",
      durationMs: 3800,
      participant: "bridge",
      message: "So keeping the peace has started to cost you yourself. What happens to the parts of you that don't agree?",
    },
    {
      type: "userMessage",
      id: "a_2",
      durationMs: 3000,
      participant: "him",
      message: "They go quiet. Then I go quiet. Then she says I'm distant.",
    },
    {
      type: "aiMessage",
      id: "a_ai_2",
      durationMs: 4200,
      participant: "bridge",
      message: "What she reads as distance might be you holding back everything that could upset her. That's not absence — it's effort she can't see.",
    },

    // — Maya, alone with Bridge —
    { type: "privateSessionStart", id: "b_start", durationMs: 1000, participant: "her", label: "Maya · private session" },
    {
      type: "userMessage",
      id: "b_1",
      durationMs: 3400,
      participant: "her",
      message: "I can't relax with him. He agrees with everything, so I never know what he really thinks.",
    },
    {
      type: "aiMessage",
      id: "b_ai_1",
      durationMs: 3600,
      participant: "bridge",
      message: "When you can't see what's underneath, agreement stops feeling like safety and starts feeling like a closed door.",
    },
    {
      type: "userMessage",
      id: "b_2",
      durationMs: 2800,
      participant: "her",
      message: "Exactly. So I keep my guard up, because I don't know where I stand.",
    },
    {
      type: "aiMessage",
      id: "b_ai_2",
      durationMs: 3600,
      participant: "bridge",
      message: "So what would make you feel safe isn't more agreement. It's knowing the real him — even the parts that disagree.",
    },

    { type: "inviteState", id: "invite", durationMs: 1800, title: "Both sides heard", subtitle: "Opening the shared conversation" },

    // — Bridge names the loop —
    {
      type: "pattern",
      id: "loop",
      durationMs: 7500,
      title: "The loop you're both caught in",
      nodes: [
        "Maya keeps her guard up",
        "Daniel tries to make it safe by giving in",
        "Daniel loses himself and goes quiet",
        "Maya can't read him, so she feels less safe",
      ],
      caption: "Each of you is doing the thing that makes the other feel worse — out of care.",
    },
    {
      type: "bridgeSummary",
      id: "summary",
      durationMs: 4600,
      title: "Before you talk",
      bullets: [
        "For Maya, safety comes from knowing where she stands.",
        "Daniel has been trading himself for her calm.",
      ],
      insight: "What feels like safety to him feels like distance to her.",
    },
    {
      type: "bridgePrompt",
      id: "prompt",
      durationMs: 2600,
      message: "Daniel — say one thing you actually want, even if it might disappoint her.",
    },

    // — The shared conversation, reworded by Bridge —
    {
      type: "rewrite",
      id: "rw_a",
      durationMs: 9000,
      participant: "him",
      raw: "Fine, you want honesty? I'm sick of always being the one who bends. I never get a say.",
      mediated:
        "I want to be honest: I've been saying yes to keep things calm, and I've lost track of what I want. I'd like a real say — and I'm scared it will upset you.",
    },
    {
      type: "jointMessage",
      id: "j_b1",
      durationMs: 3000,
      participant: "her",
      message: "It doesn't upset me. It's the first time in months I feel like I'm talking to you.",
    },
    {
      type: "rewrite",
      id: "rw_b",
      durationMs: 8000,
      participant: "her",
      raw: "Then why didn't you just say so instead of going silent on me?",
      mediated:
        "I wish I'd known sooner. When you go quiet, I assume you're pulling away. Can you tell me when you disagree — even if it comes out messy?",
    },
    {
      type: "jointMessage",
      id: "j_a2",
      durationMs: 2800,
      participant: "him",
      message: "I can try. Will you tell me when it's too much, instead of closing off?",
    },
    {
      type: "jointMessage",
      id: "j_b2",
      durationMs: 2600,
      participant: "her",
      message: "Yes. Your honesty is what makes me feel safe.",
    },
    {
      type: "bridgeSummary",
      id: "agreement",
      durationMs: 5200,
      title: "What you agreed",
      bullets: [
        "Daniel says \"I see it differently\" out loud — even mid-argument.",
        "Maya says \"that's too much\" instead of closing off.",
        "Bridge checks in with you both on Sunday: did it feel safer?",
      ],
    },
    {
      type: "endCard",
      id: "end",
      durationMs: 3800,
      title: "Safety isn't silence.",
      subtitle: "It's being able to be yourself — together.",
      brand: "Bridge",
      cta: "Start the conversation differently",
    },
  ],
  participants: {
    him: { id: "him", displayName: "Daniel", role: "participantA" },
    her: { id: "her", displayName: "Maya", role: "participantB" },
    bridge: { id: "bridge", displayName: "Bridge", role: "mediator" },
  },
};

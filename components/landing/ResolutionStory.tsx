"use client";

import { useEffect, useState, type ReactNode } from "react";
import { ArrowDown, Check, HeartHandshake, Lock, Pause, Play } from "lucide-react";
import { BrandIcon } from "@/components/BrandMark";
import { useBridgeLocale } from "@/components/i18n/BridgeLocaleProvider";
import { cn } from "@/lib/utils";

const SCENE_MS = 6000;
const SCENES = 5;

/**
 * Landing page story: one made-up couple goes from a hurt message to an
 * agreement. Every scene sits in the same grid cell, so the card is always as
 * tall as the longest one and the page never jumps, in any language.
 */
export function ResolutionStory() {
  const { t } = useBridgeLocale();
  const s = t.story;
  const [scene, setScene] = useState(0);
  const [playing, setPlaying] = useState(false);

  // Starts after mount, and only for people who haven't asked for less motion.
  useEffect(() => {
    setPlaying(!window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);

  useEffect(() => {
    if (!playing) return;
    const id = window.setTimeout(() => setScene((n) => (n + 1) % SCENES), SCENE_MS);
    return () => window.clearTimeout(id);
  }, [playing, scene]);

  const titles = [s.hurtTitle, s.askTitle, s.softenTitle, s.hearTitle, s.agreeTitle];
  const together = scene === SCENES - 1;

  return (
    <div className="overflow-hidden rounded-xl bg-bridge-cream">
      {/* The two people, with Bridge between them. They move closer as the story goes on. */}
      <div className="relative flex items-center justify-center border-b border-bridge-mist bg-white py-5" aria-hidden>
        <Person name={s.maya} className="bg-rose-100 text-rose-800" />
        <Line on={scene >= 2} scene={scene} />
        <span
          className={cn(
            "relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl transition-all duration-700 motion-reduce:transition-none",
            together ? "scale-110 bg-bridge-sage text-white" : "bg-bridge-honey text-bridge-sage"
          )}
        >
          {together ? <HeartHandshake className="h-6 w-6" /> : <BrandIcon className="h-8 w-8" />}
        </span>
        <Line on={scene >= 3} scene={scene} />
        <Person name={s.daniel} className="bg-sky-100 text-sky-800" />
      </div>

      <div className="grid p-4 sm:p-6">
        <Scene n={0} scene={scene} title={titles[0]}>
          <Bubble side="start" who={s.maya}>{s.hurtMaya}</Bubble>
          <Bubble side="end" who={s.daniel}>{s.hurtDaniel}</Bubble>
        </Scene>

        <Scene n={1} scene={scene} title={titles[1]}>
          <p className="inline-flex items-center gap-1.5 self-start rounded-full bg-bridge-honey px-2.5 py-1 text-xs font-medium text-bridge-sage">
            <Lock className="h-3 w-3" aria-hidden />
            {s.askPrivate}
          </p>
          <Bubble side="start" who="Bridge" tone="bridge">{s.askQuestion}</Bubble>
          <Bubble side="end" who={s.maya}>{s.askAnswer}</Bubble>
        </Scene>

        <Scene n={2} scene={scene} title={titles[2]}>
          <p className="rounded-xl border border-dashed border-bridge-mist px-4 py-3 text-sm text-bridge-stone line-through decoration-rose-400 decoration-2">
            {s.hurtMaya}
          </p>
          <ArrowDown className="mx-auto h-5 w-5 text-bridge-sage" aria-hidden />
          <Bubble side="full" who={s.softenLabel} tone="bridge">{s.softenText}</Bubble>
        </Scene>

        <Scene n={3} scene={scene} title={titles[3]}>
          <Bubble side="end" who={s.daniel} tone="bridge">{s.hearDaniel}</Bubble>
          <Bubble side="start" who={s.maya} tone="bridge">{s.hearMaya}</Bubble>
        </Scene>

        <Scene n={4} scene={scene} title={titles[4]}>
          {[s.agreeOne, s.agreeTwo].map((line) => (
            <p key={line} className="flex items-start gap-3 rounded-xl border border-bridge-sage/30 bg-white px-4 py-3 text-sm leading-relaxed text-bridge-ink shadow-sm">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-bridge-sage text-white">
                <Check className="h-3 w-3" aria-hidden />
              </span>
              {line}
            </p>
          ))}
          <p className="text-center text-sm font-semibold text-bridge-sage">{s.agreeBoth}</p>
        </Scene>
      </div>

      <div className="flex items-center gap-1 px-3 pb-3 sm:px-5">
        <button
          type="button"
          onClick={() => setPlaying((p) => !p)}
          aria-label={playing ? s.pause : s.play}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-bridge-stone hover:bg-white hover:text-bridge-ink"
        >
          {playing ? <Pause className="h-4 w-4" aria-hidden /> : <Play className="h-4 w-4" aria-hidden />}
        </button>
        {titles.map((title, i) => (
          <button
            key={i}
            type="button"
            onClick={() => {
              setScene(i);
              setPlaying(false);
            }}
            aria-label={title}
            aria-current={i === scene ? "step" : undefined}
            className="group flex h-10 flex-1 items-center"
          >
            <span className="h-1.5 w-full overflow-hidden rounded-full bg-bridge-mist group-hover:bg-bridge-stone/30">
              <span
                key={`${scene}-${playing}`}
                className={cn("block h-full rounded-full bg-bridge-sage", i > scene && "w-0", i === scene && playing && "bridge-story-progress")}
                style={{ animationDuration: `${SCENE_MS}ms` }}
              />
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

function Person({ name, className }: { name: string; className: string }) {
  return (
    <span className="flex w-16 shrink-0 flex-col items-center gap-1.5">
      <span className={cn("flex h-12 w-12 items-center justify-center rounded-full text-lg font-semibold", className)}>
        {[...name][0]}
      </span>
      <span className="text-xs font-medium text-bridge-ink">{name}</span>
    </span>
  );
}

/** Dashed while they are apart, solid once their words get through. */
function Line({ on, scene }: { on: boolean; scene: number }) {
  return (
    <span
      className="relative mb-5 h-0.5 overflow-hidden transition-[width] duration-1000 ease-out motion-reduce:transition-none"
      style={{ width: `${23 - scene * 3.5}%` }}
    >
      <span className="absolute inset-0 border-t-2 border-dashed border-bridge-mist" />
      <span
        className={cn(
          "absolute inset-0 origin-left bg-bridge-sage transition-transform duration-1000 motion-reduce:transition-none rtl:origin-right",
          on ? "scale-x-100" : "scale-x-0"
        )}
      />
    </span>
  );
}

function Scene({ n, scene, title, children }: { n: number; scene: number; title: string; children: ReactNode }) {
  const active = n === scene;
  return (
    <div
      aria-hidden={!active}
      className={cn("col-start-1 row-start-1 flex flex-col", active ? "bridge-story-scene" : "invisible")}
    >
      <h2 className="text-center text-lg font-semibold tracking-tight text-bridge-ink">{title}</h2>
      <div className="bridge-story-lines mt-4 flex flex-1 flex-col justify-center gap-3">{children}</div>
    </div>
  );
}

function Bubble({ side, who, tone, children }: { side: "start" | "end" | "full"; who: string; tone?: "bridge"; children: ReactNode }) {
  return (
    <div
      className={cn(
        "rounded-2xl px-4 py-3 text-start text-sm leading-relaxed",
        side === "start" && "max-w-[88%] self-start rounded-ss-sm",
        side === "end" && "max-w-[88%] self-end rounded-se-sm",
        tone === "bridge" ? "border border-bridge-sage/30 bg-white text-bridge-ink shadow-sm" : "bg-bridge-ink text-white"
      )}
    >
      <span className={cn("mb-0.5 block text-xs font-semibold", tone === "bridge" ? "text-bridge-sage" : "text-white/70")}>{who}</span>
      {children}
    </div>
  );
}

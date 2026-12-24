"use client";

import Link from "next/link";
import { FeatureCards } from "@/components/FeatureCards";
import { LandingHero } from "@/components/LandingHero";
import { ShareAppLink } from "@/components/ShareAppLink";
import { BrandMark } from "@/components/BrandMark";
import { useBridgeLocale } from "@/components/i18n/BridgeLocaleProvider";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import { LegalLinks } from "@/components/legal/LegalLinks";
import { AccountLink } from "@/components/account/AccountLink";
import { HomeRooms } from "@/components/account/MyRooms";

function HomeHeader() {
  const { t } = useBridgeLocale();
  return (
    <header className="bridge-sticky-header">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <BrandMark />
        <div className="flex items-center gap-1.5 sm:gap-2">
          <LanguageSwitcher className="max-sm:hidden" />
          <nav className="flex items-center gap-1 sm:gap-2">
            {/* Wrapper carries the responsive rule: .bridge-btn-* sets display itself. */}
            <span className="max-md:hidden">
              <Link href="/demo" className="bridge-btn-ghost text-sm">
                {t.nav.demo}
              </Link>
            </span>
            <span className="max-sm:hidden">
              <AccountLink />
            </span>
            <Link href="/join" className="bridge-btn-ghost text-sm">
              {t.nav.join}
            </Link>
            <Link href="/create" className="bridge-btn-primary text-sm">
              {t.nav.startRoom}
            </Link>
          </nav>
        </div>
      </div>
    </header>
  );
}

function HomeFooter() {
  const { t } = useBridgeLocale();
  const linkClass = "text-bridge-stone transition-colors hover:text-bridge-ink";
  return (
    <footer className="border-t border-bridge-mist bg-white">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="flex flex-col gap-10 md:flex-row md:items-start md:justify-between">
          <div className="max-w-sm">
            <BrandMark />
            <p className="mt-4 text-sm leading-relaxed text-bridge-stone">{t.footer.blurb}</p>
          </div>
          <div className="grid grid-cols-2 gap-10 text-sm sm:gap-16">
            <div>
              <p className="font-semibold text-bridge-ink">{t.footer.getStarted}</p>
              <ul className="mt-3 space-y-2.5">
                <li>
                  <Link href="/create" className={linkClass}>
                    {t.footer.createRoom}
                  </Link>
                </li>
                <li>
                  <Link href="/join" className={linkClass}>
                    {t.footer.joinCode}
                  </Link>
                </li>
              </ul>
            </div>
            <div>
              <p className="font-semibold text-bridge-ink">Bridge</p>
              <ul className="mt-3 space-y-2.5">
                <li>
                  <Link href="/demo" className={linkClass}>
                    {t.nav.demo}
                  </Link>
                </li>
              </ul>
            </div>
          </div>
        </div>
        <div className="mt-10 flex flex-col gap-4 border-t border-bridge-mist pt-6 text-xs text-bridge-stone sm:flex-row sm:items-center sm:justify-between">
          <p className="max-w-2xl leading-relaxed">{t.footer.crisis}</p>
          <div className="flex items-center gap-4">
            <LanguageSwitcher className="sm:hidden" />
            <LegalLinks />
            <p>© {new Date().getFullYear()} Bridge</p>
          </div>
        </div>
      </div>
    </footer>
  );
}

/** The founder's own words. Stays hidden until there is text for it. */
function WhySection() {
  const { t } = useBridgeLocale();
  if (!t.why.body) return null;
  return (
    <section className="px-4 pb-20 sm:px-6">
      <div className="mx-auto max-w-2xl">
        <h2 className="bridge-heading-display text-2xl sm:text-3xl">{t.why.title}</h2>
        <p className="mt-4 whitespace-pre-line text-base leading-relaxed text-bridge-stone">{t.why.body}</p>
      </div>
    </section>
  );
}

export function HomeMarketingShell() {
  return (
    <>
      <HomeHeader />
      <main>
        <HomeRooms />
        <LandingHero />
        <FeatureCards />
        <WhySection />
        <section className="px-4 pb-20 sm:px-6">
          <div className="mx-auto max-w-2xl">
            <ShareAppLink />
          </div>
        </section>
      </main>
      <HomeFooter />
    </>
  );
}

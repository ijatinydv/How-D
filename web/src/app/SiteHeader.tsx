import type { ReactNode } from "react";

export default function SiteHeader({ homeLabel = "HOW’D", extra }: { homeLabel?: string; extra?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line py-4 sm:py-5">
      <a href="/" aria-label={homeLabel === "HOW’D" ? undefined : homeLabel} className="flex items-center gap-2 font-serif text-2xl font-semibold tracking-[-.04em]">
        <img src="/icon.svg" alt="" width="34" height="34" />
        HOW’D
      </a>
      {extra}
      <nav className="flex items-center gap-5 text-sm font-medium sm:gap-7" aria-label="Main">
        <a href="/demo/" className="hover:text-accent">Demo</a>
        <a href="/#install" className="hover:text-accent">Install</a>
        <a href="/howd-chrome.zip" download className="rounded-lg bg-accent px-4 py-2 font-semibold text-on-accent hover:bg-[#a52c24]">
          Download extension
        </a>
      </nav>
    </header>
  );
}

import Walkthrough from "./Walkthrough";
import FindLesson from "./FindLesson";
import "./home.css";

export default function Home(){
  return <main className="landing">
    <header className="flex items-center justify-between gap-3 border-b border-line py-5">
      <a href="/" className="flex items-center gap-2 font-serif text-2xl font-semibold tracking-[-.04em]"><img src="/icon.svg" alt="" width="34" height="34"/>HOW’D</a>
      <nav className="flex items-center gap-5 text-sm font-medium sm:gap-8" aria-label="Main">
        <a href="#youtube" className="hidden sm:block">YouTube</a>
        <a href="#install">Install</a>
        <a href="/demo/" className="rounded-lg border border-line px-4 py-2">Demo ↗</a>
      </nav>
    </header>
    <section className="hero">
      <div>
        <p className="mb-6 flex items-center gap-3 font-mono text-xs uppercase tracking-[.16em] text-accent"><span className="h-px w-8 bg-accent"/>Art · UI design · Math</p>
        <h1>Pick a detail.<br/><em>Replay</em> the <br/>steps.</h1>
        <p className="my-7 max-w-md text-lg leading-relaxed text-muted">Pause a YouTube tutorial and draw a box around the part you want to learn. HOW’D finds the moments that built it and replays them together.</p>
        <div className="actions">
          <a className="download" href="/howd-chrome.zip" download>
            <svg width="19" height="19" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M10 1v12m-5-5 5 5 5-5M2 14v4h16v-4"/></svg>
            Download extension
          </a>
          <a href="/demo/"><span aria-hidden="true">▶</span> Show demo</a>
        </div>
        <p className="mt-4 text-xs text-muted">Chrome desktop · Free download · <a className="underline underline-offset-4" href="#install">Installation guide</a></p>
      </div>
      <Walkthrough/>
    </section>
    <FindLesson/>
    <section id="install" className="guide">
      <div><p className="font-mono text-xs uppercase tracking-widest text-accent">Chrome extension</p><h2>From watching<br/>to doing.</h2>
        <a href="/howd-chrome.zip" download className="font-semibold text-accent underline underline-offset-4">Download ZIP ↓</a></div>
      <ol>
        <li><strong>Load the extension</strong>Extract the ZIP. Open <code>chrome://extensions</code>, enable Developer mode and choose Load unpacked. Select the extracted folder.</li>
        <li><strong>Choose a tutorial</strong>Open a YouTube watch page you have permission to analyze. Pause on the finished detail and click HOW’D. Keep the whole video visible.</li>
        <li><strong>Select and replay</strong>Choose Use current frame for indexed videos or Quick scan for the last minute or Scan from start for older edits. Select the detail and play the matches.</li>
      </ol>
    </section>
    <footer className="flex flex-wrap justify-between gap-4 border-t border-line py-7 text-sm text-muted"><span>Demo footage adapted from <a className="underline" href="https://www.youtube.com/watch?v=OnPZAq1hAj8">James Sousa, Mathispower4u</a>. Edited screen recording under <a className="underline" href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a>.</span><a href="/demo/">Explore all three demos ↗</a></footer>
  </main>;
}

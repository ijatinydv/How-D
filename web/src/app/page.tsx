import HeroLesson from "./HeroLesson";
import HeroStill from "./HeroStill";
import SiteHeader from "./SiteHeader";
import "./home.css";

const recordings = [
  { href: "/demo/", poster: "/inking.webp", category: "Art", title: "How did they ink the lashes?" },
  { href: "/demo/", poster: "/gradient.webp", category: "Design", title: "Where did that shine come from?" },
  { href: "/demo/", poster: "/howd-in-action.webp", category: "Math", title: "Where did the −9 come from?" },
];

export default function Home() {
  return (
    <main className="landing">
      <SiteHeader />
      <section className="hero">
        <div className="hero-copy">
          <p className="hero-kicker">Art, interface design, and math tutorials</p>
          <h1>How’d they<br />make that?</h1>
          <p className="hero-lead">Pause on the finished detail, select it, and replay the original moments that built it.</p>
          <div className="actions">
            <a className="download" href="/howd-chrome.zip" download>Download extension</a>
            <a href="#try">Try a detail</a>
            <a href="/demo/">Watch the recordings</a>
          </div>
          <p className="hero-note">No account. The public lessons run in the browser. Arbitrary YouTube tutorials use the Chrome extension.</p>
        </div>
        <HeroStill />
      </section>
      <div id="try">
        <HeroLesson />
      </div>
      <section className="recordings" aria-labelledby="recordings-title">
        <div className="section-head">
          <h2 id="recordings-title">Real scans, original footage</h2>
          <a href="/demo/">Open the demo</a>
        </div>
        <div className="filmstrip">
          {recordings.map(item => (
            <a key={item.category} href={item.href} className="film-card">
              <img src={item.poster} alt="" width="640" height="446" />
              <span>{item.category}</span>
              <strong>{item.title}</strong>
            </a>
          ))}
        </div>
      </section>
      <section id="install" className="guide">
        <div>
          <p className="section-kicker">Chrome extension</p>
          <h2>Use it on a tutorial you already have open.</h2>
          <a href="/howd-chrome.zip" download className="download-link">Download extension</a>
        </div>
        <ol>
          <li>
            <strong>Load the extension</strong>
            Extract the ZIP. Open <code>chrome://extensions</code>, enable Developer mode, and choose Load unpacked. Select the extracted folder.
          </li>
          <li>
            <strong>Choose a tutorial</strong>
            Open a YouTube watch page you have permission to analyze. Pause on the finished detail and click HOW’D. Keep the whole video visible.
          </li>
          <li>
            <strong>Select and replay</strong>
            Choose Use current frame for indexed videos, Quick scan for the last minute, or Scan from start for older edits. Select the detail and play the matches.
          </li>
        </ol>
      </section>
      <footer>
        <span>
          Demo footage adapted from <a href="https://www.youtube.com/watch?v=OnPZAq1hAj8">James Sousa, Mathispower4u</a>.
          Edited screen recording under <a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a>.
        </span>
        <a href="/demo/">Explore all three demos</a>
      </footer>
    </main>
  );
}

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const day = (d) => new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
const words = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];
const count = (n) => `${words[n] || n} ${n === 1 ? "finding" : "findings"}`;
const arrow = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 10h13M11 5l5 5-5 5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square"/></svg>';

function shell({ title, description, origin, path, band, main, nav = "", auto }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta property="og:type" content="article">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(origin + path)}">
<meta property="og:image" content="${esc(origin)}/share.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="canonical" href="${esc(origin + path)}">
<meta name="theme-color" content="#0D3B57">
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,300..900&family=Source+Serif+4:ital,opsz,wght@0,8..60,400..650;1,8..60,400..500&display=swap">
<link rel="stylesheet" href="/site.css">
</head>
<body>
<a class="skip" href="#main">Skip to the findings</a>
<header class="cover">
  <div class="spine" aria-hidden="true"><i></i><span>Adnan Rasool</span></div>
  <div class="topbar">
    <a class="press" href="https://adnanrasool.com">Adnan Rasool, PhD</a>
    <nav aria-label="Primary">${nav}<a href="https://adnanrasool.com">Website</a></nav>
  </div>
  <div class="cover-title">
    <p class="name"><a href="/"><span>AI and</span> <span class="pear">Learning</span></a></p>
    <p class="subtitle"><b>A short digest of new research.</b> What was found, how far to trust it, and something to try with your students.</p>
  </div>
  <div class="band">${band}</div>
</header>
<main id="main">${main}</main>
<footer class="foot"><div class="wrap">
  <span class="nm">AI and Learning</span>
  <p>${auto ? "This issue was researched, written and published automatically by AI." : "Summaries are drafted with AI assistance."} Please open the source before you quote a number.</p>
  <p>© ${new Date().getUTCFullYear()} Adnan Rasool</p>
</div></footer>
<script src="/site.js" defer></script>
</body>
</html>`;
}

const finding = (x) => `<li class="finding">
  <div class="fig">${x.figure ? `<b>${esc(x.figure)}</b><span>${esc(x.figureLabel)}</span>` : ""}</div>
  <div class="body">
    <h2>${esc(x.headline)}</h2>
    <p class="what">${esc(x.finding)}</p>
    <dl>${x.classroom ? `<div><dt>Try it in class</dt><dd>${esc(x.classroom)}</dd></div>` : ""}${x.caveat ? `<div><dt>Keep in mind</dt><dd>${esc(x.caveat)}</dd></div>` : ""}</dl>
    <p class="src"><a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.source || "Read the source")}</a>${x.date ? `<span>${esc(x.date)}</span>` : ""}</p>
  </div>
</li>`;

export function issuePage(issue, all, origin) {
  const others = all.filter((i) => i.id !== issue.id);
  return shell({
    title: `${issue.title} | AI and Learning`, description: issue.intro, origin, auto: issue.auto, path: `/issue/${encodeURIComponent(issue.id)}`,
    nav: others.length ? '<a href="#issues">Other issues</a>' : "",
    band: `<div><p class="when">${day(issue.date)}</p><h1>${esc(issue.title)}</h1><p class="intro">${esc(issue.intro)}</p></div>
      <div class="ctas"><a class="btn solid" href="#main">${count(issue.items.length)} ${arrow}</a><button class="btn ghost" id="share" type="button">Copy link</button></div>`,
    main: `<section class="wrap paper"><ol class="findings">${issue.items.map(finding).join("")}</ol></section>
      ${others.length ? `<section class="more" id="issues"><div class="wrap"><h2>Other issues</h2><ul>${others.map((i) => `<li><a href="/issue/${encodeURIComponent(i.id)}"><b>${esc(i.title)}</b><span>${day(i.date)}</span></a></li>`).join("")}</ul></div></section>` : ""}`,
  });
}
export const notePage = (title, text, origin, link) => shell({
  title: `${title} | AI and Learning`, description: text, origin, path: "/",
  band: `<div><h1>${esc(title)}</h1><p class="intro">${esc(text)}</p></div>${link ? '<div class="ctas"><a class="btn solid" href="/">Read the latest issue ' + arrow + "</a></div>" : ""}`,
  main: "",
});

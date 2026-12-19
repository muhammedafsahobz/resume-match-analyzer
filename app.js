/*
 * Resume Match Analyzer
 * Compares a resume with a job description entirely in the browser.
 * MIT License.
 */
(function () {
  "use strict";

  // ---------- Elements ----------
  const $ = (id) => document.getElementById(id);
  const resumeText = $("resumeText");
  const jobText = $("jobText");
  const resumeFile = $("resumeFile");
  const analyzeBtn = $("analyzeBtn");
  const results = $("results");

  // ---------- Word lists ----------
  const STOPWORDS = new Set((
    "a about above after again against all also am an and any are as at be because been before being below between both but by " +
    "can could did do does doing down during each few for from further had has have having he her here hers him his how i if in into " +
    "is it its itself just me more most my no nor not now of off on once only or other our ours out over own same she should so some " +
    "such than that the their theirs them then there these they this those through to too under until up very was we were what when " +
    "where which while who whom why will with would you your yours yourself etc via per within across including include includes " +
    "using use used like well new get make made one two three must may might shall us"
  ).split(/\s+/));

  // Common job-posting words that say little about the actual skills
  const GENERIC = new Set((
    "experience experienced years year work working role job candidate candidates team teams company ability able strong " +
    "excellent good great skills skill knowledge understanding responsibilities responsibility requirements required requirement " +
    "preferred plus bonus looking join opportunity position apply applicant applicants environment based related relevant " +
    "minimum least ideal ideally description qualifications qualification day days time full part hiring employer employee " +
    "benefits salary location office remote hybrid we'll you'll you're we're including help ensure provide support across " +
    "within level senior junior mid etc others other various multiple key main high highly fast paced end make sure"
  ).split(/\s+/));

  const ACTION_VERBS = [
    "led", "built", "designed", "developed", "created", "launched", "improved", "increased", "reduced", "managed",
    "delivered", "implemented", "optimized", "automated", "shipped", "owned", "mentored", "collaborated", "redesigned", "drove"
  ];

  // ---------- Text helpers ----------
  function clean(text) {
    return (text || "")
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[\u201C\u201D]/g, '"')
      .replace(/[\u2013\u2014]/g, "-")
      .toLowerCase();
  }

  function stem(word) {
    if (word.length > 5 && word.endsWith("ies")) return word.slice(0, -3) + "y";
    if (word.length > 5 && word.endsWith("ing")) return word.slice(0, -3);
    if (word.length > 4 && word.endsWith("ed")) return word.slice(0, -2);
    if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
    return word;
  }

  function tokens(text) {
    return clean(text)
      .split(/[^a-z0-9+#.]+/)
      .map((w) => w.replace(/^\.+|\.+$/g, ""))
      .filter((w) => w.length > 2 && !STOPWORDS.has(w) && !/^\d+$/.test(w));
  }

  function wordCount(text) {
    const m = (text || "").trim().match(/\S+/g);
    return m ? m.length : 0;
  }

  function escapeRe(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function aliasRegex(alias) {
    return new RegExp("(?<![a-z0-9+#])" + escapeRe(alias) + "(?![a-z0-9+#])", "g");
  }

  // Precompile skill regexes once
  const SKILL_PATTERNS = Object.entries(window.SKILLS || {}).map(([name, aliases]) => ({
    name,
    patterns: aliases.map(aliasRegex),
  }));

  function findSkills(text) {
    const t = clean(text);
    const found = new Map(); // name -> count
    for (const { name, patterns } of SKILL_PATTERNS) {
      let count = 0;
      for (const re of patterns) {
        re.lastIndex = 0;
        const m = t.match(re);
        if (m) count += m.length;
      }
      if (count > 0) found.set(name, count);
    }
    return found;
  }

  function termFreq(text) {
    const tf = new Map();
    for (const w of tokens(text)) {
      const s = stem(w);
      tf.set(s, (tf.get(s) || 0) + 1);
    }
    return tf;
  }

  function cosine(a, b) {
    let dot = 0, na = 0, nb = 0;
    for (const [k, v] of a) {
      na += v * v;
      if (b.has(k)) dot += v * b.get(k);
    }
    for (const v of b.values()) nb += v * v;
    return na && nb ? dot / (Math.sqrt(na) * Math.sqrt(nb)) : 0;
  }

  function topKeywords(text, limit) {
    const counts = new Map(); // stem -> {word, count}
    for (const w of tokens(text)) {
      if (GENERIC.has(w) || w.length < 3) continue;
      const s = stem(w);
      if (GENERIC.has(s)) continue;
      const entry = counts.get(s) || { word: w, count: 0 };
      entry.count++;
      if (w.length < entry.word.length) entry.word = w;
      counts.set(s, entry);
    }
    return [...counts.entries()]
      .filter(([, e]) => e.count >= 2)
      .sort((x, y) => y[1].count - x[1].count)
      .slice(0, limit)
      .map(([s, e]) => ({ stem: s, word: e.word, count: e.count }));
  }

  // ---------- Analysis ----------
  function analyze(resume, job) {
    const jobSkills = findSkills(job);
    const resumeSkills = findSkills(resume);

    const matched = [];
    const missing = [];
    let totalW = 0, matchedW = 0;
    for (const [name, count] of jobSkills) {
      const w = 1 + Math.log(count);
      totalW += w;
      if (resumeSkills.has(name)) { matched.push({ name, count }); matchedW += w; }
      else missing.push({ name, count });
    }
    matched.sort((a, b) => b.count - a.count);
    missing.sort((a, b) => b.count - a.count);

    const resumeTf = termFreq(resume);
    const jobTf = termFreq(job);
    const keywords = topKeywords(job, 20).map((k) => ({ ...k, found: resumeTf.has(k.stem) }));

    const skillsScore = totalW ? matchedW / totalW : null;
    const keywordScore = keywords.length ? keywords.filter((k) => k.found).length / keywords.length : 0;
    const simScore = Math.min(1, cosine(resumeTf, jobTf) / 0.6);

    const overall = skillsScore === null
      ? 0.6 * keywordScore + 0.4 * simScore
      : 0.5 * skillsScore + 0.3 * keywordScore + 0.2 * simScore;

    return {
      overall: Math.round(overall * 100),
      skillsScore: skillsScore === null ? null : Math.round(skillsScore * 100),
      keywordScore: Math.round(keywordScore * 100),
      simScore: Math.round(simScore * 100),
      matched, missing, keywords,
      checks: resumeChecks(resume),
    };
  }

  function resumeChecks(resume) {
    const t = clean(resume);
    const words = wordCount(resume);
    const verbsUsed = ACTION_VERBS.filter((v) => aliasRegex(v).test(t));
    const metrics = (resume.match(/\b\d+(\.\d+)?\s?(%|\+|x\b|k\b|lakh|crore|users|clients|projects)/gi) || []).length;
    return [
      { ok: /[\w.+-]+@[\w-]+\.[\w.]+/.test(resume), text: "Email address", tip: "Add a professional email address at the top." },
      { ok: /(\+?\d[\d\s-]{8,}\d)/.test(resume), text: "Phone number", tip: "Add a phone number so recruiters can reach you." },
      { ok: /linkedin\.com|github\.com|behance\.net|dribbble\.com|portfolio|https?:\/\//.test(t), text: "LinkedIn / portfolio link", tip: "Add a LinkedIn, GitHub, Behance or portfolio link." },
      { ok: /\b(experience|work history|employment)\b/.test(t), text: "Experience section", tip: "Add a clear \"Experience\" section." },
      { ok: /\b(education|degree|university|college|b\.?tech|bachelor|master)\b/.test(t), text: "Education section", tip: "Add an \"Education\" section." },
      { ok: /\bskills\b/.test(t), text: "Skills section", tip: "Add a \"Skills\" section that lists your tools and skills." },
      { ok: metrics >= 2, text: "Numbers & results (" + metrics + " found)", tip: "Show impact with numbers, e.g. \"increased sign-ups by 30%\"." },
      { ok: verbsUsed.length >= 3, text: "Action verbs (" + verbsUsed.length + " found)", tip: "Start bullet points with action verbs like built, led, designed, improved." },
      { ok: words >= 150 && words <= 1000, text: "Length: " + words + " words", tip: words < 150 ? "Your resume looks short — add more detail about projects and results." : "Your resume is long — trim it to the most relevant 1–2 pages." },
    ];
  }

  function buildTips(r) {
    const tips = [];
    if (r.missing.length) {
      const top = r.missing.slice(0, 5).map((s) => s.name).join(", ");
      tips.push(`If you have these skills, mention them clearly (ideally in a project or job bullet, not only the skills list): <b>${top}</b>.`);
    }
    const missKw = r.keywords.filter((k) => !k.found).slice(0, 6).map((k) => k.word);
    if (missKw.length) {
      tips.push(`Use the job's own words where they are true for you: <b>${missKw.join(", ")}</b>.`);
    }
    for (const c of r.checks) if (!c.ok) tips.push(c.tip);
    if (r.overall >= 75) tips.push("Strong match — tailor your summary line to this exact role title and apply.");
    if (!tips.length) tips.push("Looks great! Tailor your opening summary to the company and role.");
    tips.push("Only add skills you really have — recruiters and interviews will check.");
    return tips;
  }

  function label(score) {
    if (score >= 80) return ["Excellent match", "Your resume fits this job very well."];
    if (score >= 65) return ["Good match", "You fit most of what this job asks for. A few edits will make it stronger."];
    if (score >= 45) return ["Fair match", "You have part of what the job needs. Tailor your resume using the tips below."];
    return ["Low match", "This resume and job don't overlap much yet. Check the missing skills below."];
  }

  // ---------- Rendering ----------
  function chip(text, cls, extra) {
    const el = document.createElement("span");
    el.className = "chip " + (cls || "");
    el.textContent = text;
    if (extra) { const s = document.createElement("small"); s.textContent = extra; el.appendChild(s); }
    return el;
  }

  function fillChips(container, items, cls, emptyText) {
    container.replaceChildren();
    if (!items.length) {
      const p = document.createElement("p");
      p.className = "empty";
      p.textContent = emptyText;
      container.appendChild(p);
      return;
    }
    for (const it of items) container.appendChild(chip(it.name, cls, it.count > 1 ? "×" + it.count : ""));
  }

  function setBar(bar, val, value) {
    $(bar).style.width = (value ?? 0) + "%";
    $(val).textContent = value === null ? "n/a" : value + "%";
  }

  function animateScore(target) {
    const ring = $("ring");
    const color = target >= 65 ? "var(--good)" : target >= 45 ? "var(--accent)" : "var(--bad)";
    ring.style.setProperty("--c", color);
    const start = performance.now();
    const dur = 900;
    function frame(now) {
      const p = Math.min(1, (now - start) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      const v = Math.round(target * eased);
      ring.style.setProperty("--p", v);
      $("scoreValue").textContent = v;
      if (p < 1) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  let lastReport = null;

  function render(r) {
    results.hidden = false;
    animateScore(r.overall);
    const [title, summary] = label(r.overall);
    $("scoreLabel").textContent = title;
    $("scoreSummary").textContent = summary;
    setBar("barSkills", "valSkills", r.skillsScore);
    setBar("barKeywords", "valKeywords", r.keywordScore);
    setBar("barSim", "valSim", r.simScore);

    $("matchedCount").textContent = r.matched.length ? `(${r.matched.length})` : "";
    $("missingCount").textContent = r.missing.length ? `(${r.missing.length})` : "";
    fillChips($("matchedSkills"), r.matched, "good", "No listed skills from the job were found in your resume yet.");
    fillChips($("missingSkills"), r.missing, "bad", "Nothing missing — you cover every skill we detected in the job post. 🎉");

    const kw = $("keywords");
    kw.replaceChildren();
    if (!r.keywords.length) {
      const p = document.createElement("p");
      p.className = "empty";
      p.textContent = "The job description is too short to find repeated keywords.";
      kw.appendChild(p);
    }
    for (const k of r.keywords) kw.appendChild(chip(k.word, k.found ? "good" : "bad", "×" + k.count));

    const checks = $("checks");
    checks.replaceChildren();
    for (const c of r.checks) {
      const li = document.createElement("li");
      li.className = c.ok ? "ok" : "no";
      li.textContent = c.text;
      checks.appendChild(li);
    }

    const tips = buildTips(r);
    const ol = $("tips");
    ol.replaceChildren();
    for (const t of tips) {
      const li = document.createElement("li");
      li.innerHTML = t; // tips only contain our own text + escaped skill names
      ol.appendChild(li);
    }

    lastReport = { ...r, title, tips };
    results.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function toMarkdown(r) {
    const strip = (s) => s.replace(/<[^>]+>/g, "");
    return [
      `# Resume Match Report`,
      ``,
      `**Overall match: ${r.overall}% — ${r.title}**`,
      ``,
      `- Skills match: ${r.skillsScore === null ? "n/a" : r.skillsScore + "%"}`,
      `- Keyword coverage: ${r.keywordScore}%`,
      `- Text similarity: ${r.simScore}%`,
      ``,
      `## Skills you already show`,
      r.matched.length ? r.matched.map((s) => `- ${s.name}`).join("\n") : "- (none)",
      ``,
      `## Missing skills`,
      r.missing.length ? r.missing.map((s) => `- ${s.name}`).join("\n") : "- (none)",
      ``,
      `## Tips`,
      r.tips.map((t, i) => `${i + 1}. ${strip(t)}`).join("\n"),
      ``,
      `_Generated with Resume Match Analyzer_`,
    ].join("\n");
  }

  // ---------- File reading ----------
  async function readFile(file) {
    const name = file.name.toLowerCase();
    if (name.endsWith(".pdf")) {
      if (!window.pdfjsLib) throw new Error("PDF reader didn't load. Check your internet connection.");
      window.pdfjsLib.GlobalWorkerOptions.workerSrc =
        "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
      const pdf = await window.pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
      const pages = [];
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const content = await page.getTextContent();
        pages.push(content.items.map((it) => it.str + (it.hasEOL ? "\n" : " ")).join(""));
      }
      return pages.join("\n\n");
    }
    if (name.endsWith(".docx")) {
      if (!window.mammoth) throw new Error("DOCX reader didn't load. Check your internet connection.");
      const out = await window.mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
      return out.value;
    }
    return file.text();
  }

  // ---------- Sample ----------
  const SAMPLE_RESUME = `Asha Menon
UI/UX Designer · Kochi, Kerala · asha.menon@example.com · +91 98765 43210
Portfolio: behance.net/ashamenon · linkedin.com/in/ashamenon

SUMMARY
Product designer with 3 years of experience designing web and mobile apps. I turn user research into simple, accessible interfaces.

EXPERIENCE
UI/UX Designer — BrightApps, Kochi (2023 – Present)
- Redesigned the onboarding flow in Figma, which increased sign-up completion by 28%.
- Built and maintained a design system with 60+ components used by 4 product teams.
- Ran usability testing with 25 users and turned findings into prototypes.
- Collaborated with React developers to ship 12 features on time.

Graphic Designer — PixelCraft Studio (2021 – 2023)
- Designed branding and social media creatives for 30+ clients using Photoshop and Illustrator.
- Created motion graphics for product launches in After Effects.

SKILLS
Figma, Adobe Photoshop, Adobe Illustrator, After Effects, Prototyping, Wireframing, User research, Design systems, Typography, HTML, CSS

EDUCATION
B.Des in Communication Design — Kerala University (2021)`;

  const SAMPLE_JOB = `Senior Product Designer (UI/UX)

We're looking for a Product Designer to join our team and design delightful web and mobile experiences.

Responsibilities
- Own end-to-end product design: user research, wireframes, prototyping and high-fidelity UI design in Figma.
- Build and grow our design system and keep UI consistent across web and mobile.
- Run usability testing and turn research insights into design decisions.
- Work closely with product managers and React engineers in an Agile team.
- Make sure designs meet accessibility (WCAG) standards.
- Create micro-interactions and motion design for product moments.

Requirements
- 3+ years of experience in UI design and UX design for digital products.
- Expert in Figma; prototyping skills are a must.
- Strong portfolio showing user research, design systems and accessibility work.
- Basic understanding of HTML, CSS and how React components work.
- Experience with data-informed design using Google Analytics is a plus.
- Excellent communication and stakeholder management skills.`;

  // ---------- Events ----------
  function updateCounts() {
    $("resumeCount").textContent = wordCount(resumeText.value) + " words";
    $("jobCount").textContent = wordCount(jobText.value) + " words";
  }
  resumeText.addEventListener("input", updateCounts);
  jobText.addEventListener("input", updateCounts);

  resumeFile.addEventListener("change", async () => {
    const file = resumeFile.files[0];
    if (!file) return;
    const status = $("resumeStatus");
    status.textContent = "Reading " + file.name + "…";
    try {
      resumeText.value = (await readFile(file)).trim();
      status.textContent = "Loaded " + file.name;
    } catch (err) {
      status.textContent = err.message || "Couldn't read that file. Try pasting the text instead.";
    }
    resumeFile.value = "";
    updateCounts();
  });

  $("sampleBtn").addEventListener("click", () => {
    resumeText.value = SAMPLE_RESUME;
    jobText.value = SAMPLE_JOB;
    updateCounts();
  });

  $("clearBtn").addEventListener("click", () => {
    resumeText.value = "";
    jobText.value = "";
    results.hidden = true;
    $("resumeStatus").textContent = "";
    updateCounts();
  });

  analyzeBtn.addEventListener("click", () => {
    const resume = resumeText.value.trim();
    const job = jobText.value.trim();
    if (wordCount(resume) < 20 || wordCount(job) < 20) {
      alert("Please add your resume and the job description (at least 20 words each).");
      return;
    }
    render(analyze(resume, job));
  });

  $("copyBtn").addEventListener("click", async () => {
    if (!lastReport) return;
    try {
      await navigator.clipboard.writeText(toMarkdown(lastReport));
      $("copyStatus").textContent = "Copied!";
    } catch {
      $("copyStatus").textContent = "Couldn't copy — your browser blocked clipboard access.";
    }
    setTimeout(() => ($("copyStatus").textContent = ""), 2500);
  });

  // ---------- Theme ----------
  const themeBtn = $("themeToggle");
  function setTheme(t) {
    document.documentElement.setAttribute("data-theme", t);
    try { localStorage.setItem("rma-theme", t); } catch { /* storage unavailable */ }
  }
  let saved = null;
  try { saved = localStorage.getItem("rma-theme"); } catch { /* storage unavailable */ }
  setTheme(saved || (window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));
  themeBtn.addEventListener("click", () => {
    setTheme(document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark");
  });

  // ---------- Repo link (works automatically on GitHub Pages) ----------
  const repoLink = $("repoLink");
  const host = location.hostname;
  if (host.endsWith(".github.io")) {
    const user = host.split(".")[0];
    const repo = location.pathname.split("/").filter(Boolean)[0] || host;
    repoLink.href = `https://github.com/${user}/${repo}`;
  } else {
    repoLink.hidden = true;
  }

  updateCounts();

  // Expose for tests
  window.__RMA__ = { analyze, findSkills, topKeywords };
})();

# ◎ Resume Match Analyzer

**See how well your resume matches a job description — in seconds, for free, and without uploading your data anywhere.**

Paste (or upload) your resume and a job description. The tool shows:

- **Match score** (0–100%) with a breakdown: skills match, keyword coverage and text similarity
- ✅ **Skills you already show** that the job asks for
- ⚠️ **Skills missing** from your resume, ordered by how often the job mentions them
- 🔑 **Top job keywords** and whether your resume uses them
- 📋 **Resume checks** — contact details, sections, numbers/results, action verbs, length
- 💡 **Clear tips** to improve your match, plus a one-click Markdown report

🔒 **Privacy first:** everything runs in your browser. No server, no account, no tracking. Your resume never leaves the page.

## 🚀 Live demo

Open the GitHub Pages site for this repository (Settings → Pages), or run it locally (below).

## ✨ Features

| Feature | Details |
| --- | --- |
| File upload | PDF, DOCX and TXT resumes (read locally with pdf.js and mammoth.js) |
| Skill detection | 130+ skills across development, data/AI, cloud, design, marketing and soft skills, with aliases (e.g. `k8s` → Kubernetes) |
| Weighted scoring | Skills the job repeats count more |
| Dark mode | Follows your system, with a toggle |
| Mobile friendly | Works on phones and tablets |
| No build step | Plain HTML, CSS and JavaScript |

## 🛠️ Run locally

No install needed.

```bash
git clone https://github.com/<your-username>/resume-match-analyzer.git
cd resume-match-analyzer
# open index.html in your browser, or serve the folder:
python3 -m http.server 8000
# then visit http://localhost:8000
```

## 🧮 How the score works

```
overall = 50% skills match + 30% keyword coverage + 20% text similarity
```

- **Skills match** — skills from `skills.js` found in the job description, weighted by how often the job mentions each one, and how many of them your resume shows.
- **Keyword coverage** — the 20 words the job description repeats most (ignoring common filler words) and how many appear in your resume.
- **Text similarity** — cosine similarity between word-frequency vectors of the two texts.

If no known skills are found in the job post, the score uses 60% keywords + 40% similarity.

The score is a guide, not a verdict. Only add skills to your resume that you really have.

## 📁 Project structure

```
resume-match-analyzer/
├── index.html   # page layout
├── style.css    # styles, light and dark themes
├── skills.js    # skill dictionary (easy to extend)
├── app.js       # parsing, scoring and rendering
├── LICENSE      # MIT
└── README.md
```

## 🤝 Contributing

Contributions are very welcome — especially new skills for your industry.

1. Fork the repo and create a branch: `git checkout -b add-skills-for-x`
2. Add skills to `skills.js` as `"Canonical Name": ["alias one", "alias two"]` (lowercase aliases)
3. Open `index.html`, click **Try a sample**, and check that results still look right
4. Open a pull request describing what you changed

Ideas on the roadmap:

- [ ] More skills for healthcare, finance, teaching and other fields
- [ ] Multi-language support (Malayalam, Hindi and more)
- [ ] Highlight matched words inside the resume text
- [ ] Compare one resume against several jobs at once

Found a bug or have an idea? Please [open an issue](../../issues).

## 📄 License

[MIT](LICENSE) © 2026 Muhammed Afsah P

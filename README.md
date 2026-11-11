# Digital Poppa Academy — Static Site

A plain HTML / CSS / JS conversion of the original FastAPI project,
ready to host for free on **GitHub Pages**.

---

## File layout

```
index.html      ← the whole page (was templates/index.html + Jinja2 tags)
styles.css      ← unchanged from the original static/styles.css
main.js         ← updated: same behaviour, fully commented
assets/
  favicon.png
  logo-primary.png
  academy-*.svg  ← all illustration SVGs
```

---

## What was removed / changed

| Original                        | Static version                              |
|---------------------------------|---------------------------------------------|
| `app.py` (FastAPI server)        | Deleted — not needed for static hosting     |
| `api/index.py` (Vercel entry)    | Deleted                                     |
| `requirements.txt`              | Deleted                                     |
| `vercel.json`                   | Deleted (GitHub Pages needs no config file) |
| `{{ cache_version }}` in `<link>`/`<script>` | Removed — plain paths used     |
| `/static/assets/…` paths        | Changed to `assets/…` (relative)           |
| Form submits to FastAPI          | Local success state + WhatsApp link         |

---

## How to deploy on GitHub Pages

1. Create a new repo on GitHub (can be private or public).
2. Push this folder as the repo root:
   ```bash
   git init
   git add .
   git commit -m "Initial static site"
   git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPO.git
   git push -u origin main
   ```
3. Go to **Settings → Pages → Source** and choose:
   - Branch: `main`
   - Folder: `/ (root)`
4. Click Save. Your site will be live at:
   `https://YOUR_USERNAME.github.io/YOUR_REPO/`

> GitHub Pages serves the site via a global CDN — fast, free, and no
> Python runtime required.

---

## Adding real form submissions (optional)

The reservation form currently shows a local success message.
To receive actual submissions by email, use **Formspree** (free tier
allows 50 submissions/month — enough to track the first 50 signups):

1. Sign up at https://formspree.io and create a new form.
2. Copy your endpoint, e.g. `https://formspree.io/f/xnqkyzab`.
3. In `main.js`, find `handleFormSubmit()` and replace its body with:

```js
async function handleFormSubmit(form) {
  const data = new FormData(form);
  try {
    const res = await fetch("https://formspree.io/f/YOUR_FORM_ID", {
      method: "POST",
      body: data,
      headers: { Accept: "application/json" },
    });
    const status = form.querySelector(".form-status");
    if (res.ok) {
      status.className = "form-status is-success";
      status.innerHTML = `Thanks! We'll be in touch. <a href="${whatsappUrl}" target="_blank" rel="noopener">Continue on WhatsApp</a>`;
      form.querySelector('button[type="submit"]').disabled = true;
      form.querySelectorAll("input").forEach(f => f.setAttribute("readonly","readonly"));
      if (floatingCta) floatingCta.classList.remove("is-visible");
    } else {
      status.className = "form-status is-error";
      status.textContent = "Something went wrong. Please try WhatsApp instead.";
    }
  } catch {
    form.querySelector(".form-status").textContent = "Network error. Please try WhatsApp.";
  }
}
```

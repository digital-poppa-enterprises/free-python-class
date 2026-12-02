# Digital Poppa Academy — Static Site

A plain HTML / CSS / JS conversion of the original FastAPI project,
ready to host for free on **GitHub Pages**.

---

## File layout

```
index.html      ← the whole page (was templates/index.html + Jinja2 tags)
styles.css      ← unchanged from the original static/styles.css
main.js         ← updated: same behaviour, fully commented
images/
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
| `/static/assets/…` paths        | Changed to `images/…` (relative)            |
| Form submissions                 | Google Apps Script endpoint stores entries   |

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

## Reservation form submissions

The Apps Script source is in `apps-script/Code.gs`. It saves submissions
to a JSON file in Google Drive and returns the matching response message
expected by the forms. The reservation forms POST to the deployed web app URL configured as
`applicationEndpoint` in `scripts/config.js`. The hidden-iframe submission pattern
avoids needing cross-origin `fetch` access, and the page only reports success
after receiving a matching response message from that endpoint.

The submitted fields are `fullName`, `contact`, `email`, and optional
`learningGoals`, plus a generated `requestId` used to match the response. The
Apps Script web app must save those fields and return a page that sends this
message to the parent window:

```js
window.top.postMessage(
  {
    type: "application-submission-result",
    requestId: requestIdFromSubmittedForm,
    success: true,
  },
  "*"
);
```

### Deploying the Apps Script

1. Open your Apps Script project and replace its code with
   [apps-script/Code.gs](apps-script/Code.gs).
2. In **Project Settings → Script Properties**, add `RECIPIENT_EMAIL` with the
   email address that should receive the weekly summary.
3. Set the project timezone in **Project Settings**. The default digest schedule
   is Monday at about 9:00 AM in this timezone.
4. Save the project and run `authorizeSubmissionStorage` once from the Apps
   Script editor. Approve the requested Google Drive access. This only checks
   Drive access; it does not create the submissions file.
5. Run `installWeeklyDigestTrigger` once and approve the requested email and
   trigger permissions. This installs or replaces the Monday digest trigger.
6. Choose **Deploy → Manage deployments**, edit the existing web app deployment,
   select **New version**, and deploy it. Keep **Execute as** set to your account
   and **Who has access** set to **Anyone** so the website can submit forms.
7. Confirm the deployment URL ending in `/exec` matches
   `applicationEndpoint` in `scripts/config.js`. Updating a deployment version
   normally keeps its URL unchanged.

The JSON file contains an array of submissions with `submittedAt`, `requestId`,
`fullName`, `contact`, `email`, and `learningGoals` fields. The script validates
required fields and input lengths, avoids duplicate request IDs, and writes the
file while holding a script lock. Since **Anyone** access makes the endpoint
publicly callable, do not collect sensitive information and consider adding
CAPTCHA or another anti-spam measure before broad promotion.

The file `free-python-class-submissions.json` is created in the deploying
account's Drive only when the first valid submission is saved. This project
emails a plain-text summary every Monday at about 9:00 AM in the project
timezone, but only when there are submissions not yet included in a digest.
Older records without an `emailedAt` value are included in the first digest.
After a successful email, those records are marked with `emailedAt` in the
JSON file. If there are no new submissions, no email is sent.

The script uses the file ID saved in its `SUBMISSIONS_FILE_ID` script property.
If that file is missing or inaccessible, submissions fail rather than silently
creating a replacement file. Check the Apps Script execution log and restore
access to the configured file before accepting new submissions.

The browser accepts responses only from Google Apps Script origins with a
matching, unpredictable request ID. The form preserves the user's answers if
the save fails or times out. After a successful save, the success message stays
visible for three seconds; the submitted form is then cleared and unlocked.

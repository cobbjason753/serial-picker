# Serial Number Picker: setup guide

A small web app where people on your list sign in with an emailed code and choose a watch serial number from 1 to 300. No two people can hold the same number.

- **People's page:** `https://serial.ozenwatch.com` (or whichever address you choose)
- **Admin page:** the same address plus `/admin`

## How it works

1. You upload a list of emails on the admin page.
2. A person enters their email. If the email is on the list, they get a 6-digit code by email. The page always says "Check your email", so it never reveals who is on the list, and it tells them to contact support@ozenwatch.com if nothing arrives within 5 minutes.
3. They see all 300 numbers. Taken and reserved numbers are greyed out, and the grid updates every 15 seconds.
4. They pick a number and confirm it, and a confirmation email is sent. Until selection closes they can switch to a different free number. Their old number becomes free again, and a new confirmation email is sent.
5. When the deadline passes, or you click **Close selection now**, all numbers become final.
6. You download the master list (CSV) from the admin page.

There are no accounts or passwords for buyers. The only stored data is the email list, who holds which number, a log of changes, and login codes, which are deleted after use.

---

## One-time setup (about an hour)

You need three free accounts: **Neon** (database), **Vercel** (hosting) and your existing **Google Workspace** (email).

### 1. Google Workspace: let the app send email

The app signs in to one Workspace mailbox and sends email as that mailbox.

1. Choose the sending account. It must be a real user mailbox (one you can sign in to), not a Google Group or an alias. `support@ozenwatch.com` works if it's a real mailbox. If it's a group, use another mailbox such as `noreply@ozenwatch.com`.
2. Sign in to that account and turn on **2-Step Verification**: <https://myaccount.google.com/security>.
3. Create an **App Password**: <https://myaccount.google.com/apppasswords>. Name it "Serial picker" and copy the 16-character password.
   - If the App Passwords page is missing, a Workspace admin needs to allow 2-Step Verification in the Admin console under **Security → Authentication → 2-Step Verification**.
4. Note these values for step 3:
   - `SMTP_USER` = the mailbox address, e.g. `support@ozenwatch.com`
   - `SMTP_PASS` = the 16-character App Password, with no spaces
   - `MAIL_FROM` = `Ozen Watch <support@ozenwatch.com>` (use the same address as `SMTP_USER`)

Gmail lets one mailbox send up to 2,000 emails a day, far more than 300 people will need.

### 2. Neon: create the database

1. Sign up at <https://neon.tech> (the free plan is enough).
2. Create a project named `serial-picker` in a region near your buyers (e.g. US East).
3. Copy the **connection string**. It starts with `postgresql://` and ends with `?sslmode=require`. This is your `DATABASE_URL`.

The app creates its own tables the first time it runs.

### 3. Vercel: put the app online

1. Sign up at <https://vercel.com> (the free Hobby plan is enough).
2. Upload the project using either method:
   - **GitHub (easiest to update later):** push this folder to a private GitHub repository, then in Vercel click **Add New → Project** and import it.
   - **Command line:** in this folder, run `npx vercel` and follow the prompts.
3. In the Vercel project, open **Settings → Environment Variables** and add:

   | Name | Value |
   |---|---|
   | `DATABASE_URL` | Neon connection string from step 2 |
   | `SESSION_SECRET` | A long random string. Generate one with `openssl rand -base64 48` in Terminal |
   | `ADMIN_PASSWORD` | A strong password for `/admin` (at least 12 characters) |
   | `SMTP_USER` | From step 1 |
   | `SMTP_PASS` | From step 1 |
   | `MAIL_FROM` | From step 1 |
   | `SUPPORT_EMAIL` | `support@ozenwatch.com` |
   | `CODE_WAIT_MINUTES` | `5` (the "X minutes" in the "contact support" message) |
   | `TIMEZONE` | Time zone used for the deadline in emails, e.g. `America/New_York`, `America/Chicago` or `America/Los_Angeles` |

4. Redeploy so Vercel picks up the variables: **Deployments → ⋯ → Redeploy**.

### 4. Give it your own address

1. In Vercel, open **Settings → Domains** and add `serial.ozenwatch.com`.
2. Vercel shows a **CNAME** record. Add it wherever the DNS for `ozenwatch.com` is managed (your domain registrar, Cloudflare, etc.).
3. Wait a few minutes until Vercel shows the domain as valid. HTTPS is set up automatically.

### 5. Link it from Framer

In Framer, add a button or link such as **"Choose your serial number"** that points to `https://serial.ozenwatch.com`.

Use a normal link rather than embedding the app in an iframe. Safari and other browsers block the sign-in cookie inside embedded frames, so an embedded version would fail for many people.

---

## Running the campaign

Go to `https://serial.ozenwatch.com/admin` and sign in with `ADMIN_PASSWORD`.

1. **Reserve numbers** first, e.g. `1, 300` or `1-10`, with an optional note. Reserved numbers are greyed out for everyone.
2. **Test with yourself:** add your own email, sign in on the main page, pick a number, and check that both emails arrive and don't land in spam. Then use **Set number → blank** to clear your test pick, or **Remove** yourself.
3. **Add people:** upload a CSV or text file, or paste emails, one per line. A name can go in a second column (`email,name`). Duplicates are skipped, and you can add more people at any time.
4. **Set the deadline** once you know it. It's shown to buyers on the page and in their confirmation emails. You can change or remove it at any time.
5. Announce the link to your buyers.
6. While selection is open, the admin page shows how many numbers are chosen, how many are still available, and who hasn't chosen yet. You can also:
   - **Set number** to assign or move someone's number yourself. This works even after closing.
   - **Remove** a person, which frees their number.
7. **Close:** selection closes automatically at the deadline, or you can click **Close selection now**. You can reopen it if needed.
8. **Download master list (CSV)** gives one row per serial 1–300 showing who holds it, plus anyone who never chose. **Download change log** lists every pick and change with timestamps.

### After the campaign

Once the watches are engraved and you've saved the master list, you can delete the Neon project. That erases all stored emails and picks.

---

## Trying it on this Mac

Node.js is installed in `~/.local/node`. To run the app locally:

```bash
cd "/Users/jasoncobb/Claude Code/Serial Number Picker" && PATH="$HOME/.local/node/bin:$PATH" npm run dev
```

Then open <http://localhost:3000>. The local admin password is set in `.env.local`.

Locally, emails are not sent. They are printed in the Terminal window instead, so you can copy the sign-in code from there. Local data is stored in the `.localdb` folder; delete that folder to start fresh.

## Changing settings later

These optional variables can be added in Vercel:

| Name | Default | What it does |
|---|---|---|
| `SERIAL_MAX` | `300` | Highest number people can pick |
| `BRAND_NAME` | `Ozen Watch` | Name shown on the page and in emails |
| `CODE_TTL_MINUTES` | `10` | How long a sign-in code stays valid |

Other built-in limits: a person can request a new code once a minute, has 5 tries per code, and stays signed in for 2 hours.

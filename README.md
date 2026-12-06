# Bookie

WhatsApp AI booking assistant + Operator Dashboard for BucketListt and OkGhumo.
Next.js 16 (App Router, TypeScript, Tailwind) · Supabase · WhatsApp Cloud API · Claude (`claude-sonnet-5-5`) · Open-Meteo · FullCalendar.

---

## 1. Run it

You need **Node.js 20+** (check with `node -v`) and a free **Supabase** project.

**Step 1. Open a terminal inside the `bookie` folder** (in VS Code: Terminal → New Terminal; it opens in the folder you opened).

```bash
cd bookie        # only if you're not already inside it (you should see package.json with `ls`)
```

**Step 2. Install packages. Do this once, before anything else.**

```bash
npm install
```

> Seeing `next: command not found` or `tsx: command not found`? You skipped this step. Run `npm install` and try again.

**Step 3. Fill in `.env.local`** (already in the folder, values are blank):

| Variable | Where to get it | Needed for |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → API → Project URL | everything |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Project Settings → API Keys → `service_role` secret | everything |
| `SUPABASE_DB_URL` | Supabase → **Connect** (top bar) → **Session pooler** → copy URI, put your DB password in it | `npm run reset` + Reset button |
| `GEMINI_API_KEY` | **free**: aistudio.google.com/apikey → Create API key | Bookie's AI replies (optional) |
| `ANTHROPIC_API_KEY` | console.anthropic.com → API Keys (paid) | only if you'd rather use Claude (optional) |
| `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID` | developers.facebook.com → your app → WhatsApp → API Setup | real WhatsApp messages |
| `APP_BASE_URL` | your ngrok URL, e.g. `https://abcd.ngrok-free.app` | links inside WhatsApp messages |
| `SESSION_SECRET` | optional, any long random string | signing login cookies (falls back to the service role key) |

**Step 4. Create the tables and demo data:**

```bash
npm run reset
```

> `npm run reset` failing? Paste `supabase/schema.sql` then `supabase/seed.sql` into Supabase → SQL Editor → Run.
> Put your team's phone numbers in the marked block at the top of `supabase/seed.sql` first.

**Step 5. Start the app:**

```bash
npm run dev
```

Open http://localhost:3000. You'll see the Bookie login screen.

**Something not working?** Open http://localhost:3000/api/health. It says exactly which setting or table is wrong.
The login page shows the same list in a red box, and the terminal prints it when `npm run dev` starts.
Common ones:
- Key: `SUPABASE_SERVICE_ROLE_KEY` must be the **service_role / secret** key (starts with `sb_secret_` or is the legacy `service_role` JWT). The publishable / anon key will not work.
- Tables: "tables are missing" or "older version" means run `npm run reset` (or paste `supabase/schema.sql`, then `supabase/seed.sql` into the SQL Editor).
- After changing `.env.local`, stop `npm run dev` (Ctrl+C) and start it again.

**Bookie's brain:** with `GEMINI_API_KEY` set, Bookie uses Gemini. With no AI key at all, Bookie still works
using built-in rules: it answers prices, slots and availability, books, refuses rule breaks (e.g. under 18),
sends postpone/cancel links, sends discount asks to your Inbox and flags angry customers. If Gemini errors or
hits its free daily limit, Bookie quietly switches to the built-in rules. `/api/health` shows which one is active.

**Messaging customers from the dashboard:** in the Inbox (chat replies, approval notes) and on Bookings
(**Message** button), type a quick note and click **Polish with AI**. Gemini rewrites it into a short, friendly
WhatsApp message in the customer's language using their booking and chat. Edit it if you like, then send.
Without `GEMINI_API_KEY` your text is sent as typed.

**Demo logins** (password for all: `bookie123`):

| Email | Company |
|---|---|
| `bookings@skyhighrishikesh.in` | Sky High Rishikesh (approved) |
| `hello@ghumotreks.in` | Ghumo Treks (approved) |
| `dive@coraldiversgoa.in` | Coral Divers Goa (pending, shows the "under review" screen) |
| `fly@birskyflyers.in` | Bir Sky Flyers (paragliding, camping) |
| `surf@tidalwavesgoa.in` | Tidal Waves Goa (surfing, parasailing) |
| `dive@bluelagoonandaman.in` | Blue Lagoon Andaman (scuba, sea walk) |

Each operator only sees its own customers (people who booked with them, have an inbox item, or were added by hand). Brand-new people who haven't booked yet show as **New lead** for everyone. Add the 3 newer operators to an existing database by pasting `supabase/demo-operators.sql` into the Supabase SQL Editor (safe to run twice); `npm run reset` includes it.

New operators sign up with **Create an account**. They land on an "Account under review" screen until
someone approves them at **http://localhost:3000/admin**.

Only Supabase is required to see the dashboard. Without WhatsApp keys everything still works, and the
**Chats** tab shows every customer's conversation with Bookie. Type a message (or polish it with AI) and it reaches the customer marked as from your company. Use **Bookie on / paused** to reply yourself only.

## Fun layer + phone demo (v6)

**Upgrading from v5?** Paste `supabase/upgrade-v6.sql` into Supabase > SQL Editor > Run (adds mood columns, keeps your data).
Or run `npm run reset` to start fresh.

- **Phone demo:** open http://localhost:3000/phone (or "Phone demo ↗" in the dashboard). A messaging app in a phone frame:
  Bookie plus a few dummy chats. Pick who you're chatting as on the right. It uses the real Bookie, and anything you do in
  the dashboard (approve, Message, missed call, weather check) lands on the phone within 2 seconds. No WhatsApp needed.
- **Mood memory:** every message updates the customer's mood (chill, curious, haggler, timepass, rude, confused) and a goodwill
  score. See it in **Customers**, with a **Fun mode** switch per customer.
- **Roast safety:** Bookie only roasts customers who are clearly playing along (lol, bro, emojis, timepass). Respectful words
  (ji, aap, please, beta), confused messages, booked ages outside 18 to 30, or Fun mode off keep it polite.
- **Discount ladder:** 1st ask funny line + asks the operator, 2nd a meme, 3rd a Bollywood voice note, 4th a freebie offer
  (GoPro video, photo shoot, ₹200 off a ride) that goes to the Inbox when they pick one.
- **Good vibes perk:** chill, respectful customers get 5% off their next booking automatically (shown in Customers and on the booking).
- **Memes and voice notes:** `public/memes/audio` (your clips) and `public/memes/img` (meme cards). Add more by dropping a file in
  and adding one line to `MEMES` in `lib/fun.ts`.
- **Adventure photos:** searched live on Openverse (free, no key). If it's unreachable, local postcards in `public/memes/photos` are used.
- On real WhatsApp, memes and voice notes need `APP_BASE_URL` set to your ngrok URL so Meta can download them.

## Live, mobile and your own look (v7)

- **Open the dashboard on your phone:** keep `npm run dev` running on the laptop, put the phone on the same Wi-Fi, and open the **Network** address that `npm run dev` prints (for example `http://192.168.1.5:3000`). On Windows, click "Allow" if the firewall asks. Or use your ngrok link from anywhere.
- **Live:** new customer messages, approvals, bookings and mood changes pop up as notifications and the pages update by themselves (no refresh). The green "Live" dot shows it's connected.
- **Settings:** pick an accent colour, sidebar colour, display name and logo. Run `supabase/upgrade-v7.sql` once (or set `SUPABASE_DB_URL`, then it runs by itself) so it is saved to your account; without it, it's saved in that browser only.

## 2. Connect WhatsApp (for the real phone demo)

1. Meta app → WhatsApp → **API Setup**: copy the temporary token + Phone number ID into `.env.local`.
   Add each demo phone under **To** and confirm the code it receives.
2. `ngrok http 3000` in a second terminal. Put the https URL in `APP_BASE_URL`, then restart `npm run dev`.
3. WhatsApp → **Configuration** → Webhook → Edit: callback `https://<ngrok>/api/whatsapp`, verify token `bookie123`.
   Verify and save, then **Manage** → subscribe to **messages**.
4. From a demo phone, WhatsApp "hi" to the test number. Bookie replies.

Notes: the temporary token expires after ~24h (error 401 → regenerate). Error 131030 = phone not added under "To".
The Meta test number can only send free-form messages to someone who messaged it in the last 24h, so
**send "hi" from each demo phone before the demo** (the missed-call button relies on this).

## 3. Pages

| URL | What |
|---|---|
| `/` | Log in |
| `/signup` | Create an account (6 steps, "Fill with sample data" link) |
| `/admin` | Approve pending operators (not linked from the app) |
| `/dashboard` | Today: stats, schedule, "Needs you", demo tools (missed call, weather check, reset). Only your own company's data |
| `/dashboard/inbox` | Approvals, flagged chats, weather alerts (live, refreshes every 3s) |
| `/dashboard/calendar` | Week view coloured by payment status |
| `/dashboard/bookings` | Table with filters + search |
| `/dashboard/chats` | Every customer chat; write to customers yourself, pause Bookie |
| `/b/<token>` | Customer's one-click postpone / prepone / cancel page, e.g. `/b/priya-raft` |

## 4. Demo script (~3 min)

Run `npm run reset` right before. Log in as `bookings@skyhighrishikesh.in` and a phone ready.

- [ ] **Saturday 8am rush.** Dashboard → Simulate missed call → pick the demo phone → **Call**. Phone buzzes with Bookie's message.
- [ ] **Postpone.** On the phone: "I want to postpone my rafting". Bookie sends the one-click link → open → Postpone → pick a slot → confirm. Phone gets the confirmation; **Calendar** shows the new slot.
- [ ] **Group discount.** "We are 12 people for rafting on Sunday, any group discount?" → Bookie says it checked with the operator → **Inbox** card appears → type a note → **Approve** → phone buzzes "Good news! 🎉".
- [ ] **Rules are code.** "Book skydiving this Sunday 10am, I'm 16" → Bookie refuses, quoting the 18+ rule.
- [ ] **Angry customer.** "This is ridiculous, nobody answers your phone!!" → flagged → Inbox → type a reply → phone gets "👤 Message from operator: …" → **Hand back to Bookie**.
- [ ] **Weather.** Dashboard → tick Force bad weather → **Run check** → customers get an alert + free reschedule link; Inbox shows weather cards.
- [ ] **Returning customer.** As Rahul: "hi" → "Welcome back Rahul! Same 10am rafting slot as last time?"
- [ ] **Onboarding.** `/signup` → Fill with sample data → submit → `/admin` → Approve → refresh, you are in the new dashboard.
- [ ] **Off-topic.** "Write me a poem" → politely refused (WhatsApp Business policy).
- [ ] **Future scope slide:** AI voice bot, real telephony (Exotel/Twilio missed-call webhook + approved WhatsApp template), payments, analytics.

Tip: if WhatsApp acts up on stage, run the same script in the **Phone demo** (`/phone`).

## 5. How it works

- `app/api/whatsapp/route.ts`: webhook. Replies to Meta instantly, then thinks in the background (`after()`).
  If the chat is in `human` mode (an operator took over) it only stores the message.
- `lib/llm.ts`: `runBookie(phone, text)` builds context (memory, bookings, last 15 messages, approved operators'
  activities + rules + guidelines) and runs the Claude tool loop. Swap providers here.
- `lib/tools.ts`: the 11 tools Bookie can call. `lib/rules.ts`: pure functions for age/weight/group/refund/fee/weather rules.
  The AI never decides a rule; it quotes what the code returns.
- `lib/bookingOps.ts`: availability, reschedule, cancel (shared by Bookie and the `/b/<token>` page).
- `lib/weather.ts` + `app/api/weather/check/route.ts`: Open-Meteo forecast vs `max_wind_kmh` / `max_rain_mm`.
- `supabase/schema.sql` + `seed.sql`, `scripts/reset-demo.ts` (`npm run reset`).

Never commit `.env.local`.

## v7.4: Clear chat, Reset demo, Add customer

- **Clear one chat:** in Chats, press 🧹 Clear in the chat header, or type `/clear` in the message box. In the phone demo, type `/clear` or press "Clear this chat". The messages go, and Bookie forgets that customer's mood, haggle count, perks and memory summary. Bookings stay.
- **Reset demo:** the 🧹 Reset demo button on the Chats page clears every chat for your customers and new leads.
- **Add customer:** on Today, Customers and Chats. The number is optional: type anything (even `XXX`) and a demo number is made up. The chat opens right away, and "📱 Be this customer" opens the phone demo as that person.

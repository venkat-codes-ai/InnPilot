# InnPilot

**Self check-in for motels.** Guests book, verify their ID and sign on their phone. They get a QR code and PIN that open their room only during their stay.

![Tests](https://github.com/venkat-codes-ai/innpilot/actions/workflows/test.yml/badge.svg)

![Booking page, guest key page and door simulator](docs/guest-flow.png)

## Why I built it

Motel guests often book and pay online, then still wait at the front desk to show ID, sign a form and collect a key. Large hotel brands already offer mobile keys. InnPilot explores a simple version for small, independent motels.

> **Project status:** working prototype. Payment, ID check, people count and door lock are simulated. It is not ready for real guests.

## What it does

| Guest | Door | Staff |
|---|---|---|
| Books a room | Accepts a PIN or QR code | Sees live room status |
| Passes an ID and age check | Refuses early and expired codes | Helps guests who fail a check |
| Signs the guest card | Locks after 5 wrong tries | Replaces codes and checks guests out |
| Gets a room number and code | Reports extra people | Reads the activity log |
| Asks the assistant a question | | Replies when the assistant can't help |
| | | Sees rooms booked and income in reports |

![Staff dashboard](docs/dashboard.png)

## How it works

```mermaid
flowchart LR
  G[Guest phone] --> W[Cloudflare Worker<br>all rules checked here]
  S[Staff dashboard] --> W
  D[Door lock or simulator] --> W
  C[Timer, every 10 minutes] --> W
  W --> DB[(D1 database)]
```

A booking moves through these steps:

```mermaid
stateDiagram-v2
  [*] --> ID_check: booked
  ID_check --> Sign: passed
  ID_check --> Staff_help: failed
  Staff_help --> Sign: approved by staff
  Sign --> Waiting_for_room: signed
  Waiting_for_room --> Code_active: clean room found
  Code_active --> Checked_out: checkout time
  Checked_out --> [*]
```

## Guest assistant

![Guest chat with the assistant](docs/assistant.png)

```mermaid
flowchart TD
  Q[Guest question] --> U{Sounds like an emergency?}
  U -- yes --> E[Fixed answer: call 911<br>Staff alerted, AI skipped]
  U -- no --> A{Answer in the motel's saved facts?}
  A -- yes --> R[Short answer]
  A -- no --> S[Sent to staff, reply appears in the chat]
```

- The owner writes the facts on the dashboard. The AI is told to use only those and to pass everything else to staff.
- The server does not send the AI the guest's name, email, room number, PIN or QR code.
- The AI can't change a booking or open a door. It only returns text.
- If the AI is off or fails, the server matches the question to a saved answer by its words, so the project also runs without an AI account.

AI is off by default. The section on putting it online shows how to turn it on. The AI path is tested with a stand-in model, not yet with the live one.

## Public demo

With `DEMO_MODE` on, the staff page has an **Explore the demo** button. It opens the dashboard with sample guests and no password. The demo account can't change rules, assistant answers or staff accounts. Online, all bookings and messages are replaced with fresh samples once a day.

![Reports on the staff dashboard](docs/reports.png)

## Problems I focused on

| Problem | Solution |
|---|---|
| Two guests take the last room at the same moment | One SQL statement checks for space and saves the booking |
| Two guests get the same room | A unique database index allows one active guest per room |
| A stolen database reveals door codes | Codes are calculated with HMAC-SHA256 from a secret key and never stored |
| Someone sends many PIN guesses at once | Each try is counted before the code is checked |
| Someone guesses staff passwords | Passwords are hashed with PBKDF2, and login tries are limited |
| Another website sends requests as a signed-in user | Strict cookies, origin checks and a content security policy |
| A guest tries to trick the AI into revealing a door code | The AI never receives codes and has no tools |
| Old guest details pile up | Names, emails and questions are deleted automatically after 30 days, or a time the owner chooses |
| A staff password leaks | Changing it signs out every other device |
| Demo visitors change or keep other people's data | They get a limited role, and the server resets the data every day |
| Checkout time shifts with daylight saving | Times are calculated in the motel's own time zone |

## Built with

- **Server:** JavaScript on Cloudflare Workers
- **Database:** Cloudflare D1 (SQLite)
- **AI:** Cloudflare Workers AI (optional)
- **Pages:** HTML, CSS and JavaScript, without a framework
- **Quality:** Node.js test runner, ESLint, Prettier and GitHub Actions

## Run it on your computer

You need [Node.js](https://nodejs.org) 22 or newer. These commands are for Windows Command Prompt. On Mac or Linux, use `cp` in place of `copy`.

```
npm install
copy .dev.vars.example .dev.vars
npm run setup
npm run dev
```

| Command | What it does |
|---|---|
| `npm install` | Downloads the tools the project needs |
| `copy ...` | Makes your private settings file, which Git ignores |
| `npm run setup` | Creates a local database with 8 sample rooms |
| `npm run dev` | Starts the site at http://localhost:8787 |

Then try a full stay:

1. Open http://localhost:8787/staff and create the owner account. The setup key is the `SETUP_KEY` value in `.dev.vars`.
2. Open http://localhost:8787 and book a room for today.
3. Run the ID check and sign with the same name.
4. Click **Try it on the door simulator**, then **Scan guest QR code**.
5. If it says you're early, click **1 hour later** on the staff dashboard until it is past 3 PM. Scan again and the door opens.

## Tests

```
npm test
npm run check
```

`npm test` runs 23 tests on the real server code with a temporary database. They cover door times, wrong PINs, double booking, waiting for a clean room, staff permissions, the assistant, data deletion, the public demo, reports and daylight saving. `npm run check` looks for code style and common mistakes. GitHub runs both after every change.

## Project structure

```
src/
  index.js    receives requests
  rooms.js    bookings, room assignment, checkout
  door.js     decides whether a door may open
  codes.js    makes PINs and QR codes
  guest.js    guest booking page data
  assistant.js answers guest questions
  cleanup.js  deletes old guest details
  demo.js     sample guests and the daily demo reset
  report.js   rooms booked and income for each night
  staff.js    dashboard actions
  auth.js     passwords and login sessions
  dates.js    time zone calculations
  util.js     shared helpers
public/       web pages
migrations/   database tables and sample rooms
test/         automatic tests
```

## Put it online

1. `npx wrangler login` connects your Cloudflare account.
2. `npx wrangler d1 create innpilot-db` creates the online database. Copy its `database_id` into `wrangler.jsonc`.
3. To use AI, remove the `//` before `"ai"` in `wrangler.jsonc`. Cloudflare includes a free daily amount.
4. `npm run deploy` creates the tables and uploads the project.
5. `npx wrangler secret put APP_KEY` saves a secret online. Repeat for `SETUP_KEY` and `DOOR_KEY`. Use long random values, not the sample ones.
6. Open `/staff` and create the owner account right away.

Demo mode deletes all bookings once a day. Turn it off before keeping any real data.

## Next steps

- [ ] Email each guest their private check-in link
- [ ] Test with one real smart lock
- [ ] Connect a payment provider and an ID verification provider in test mode
- [ ] Connect a motel booking system
- [x] Guest assistant with staff handoff
- [x] Password change and automatic deletion of old guest data
- [x] Public demo and reports
- [ ] Test the assistant with the live AI model

Some places, including New York City, require front desk staffing. Some also require motels to keep guest records for a set time, so check before choosing when details are deleted. Each location needs a legal review before real use.

## Credits

QR codes are drawn with [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) by Kazuhiko Arase (MIT license).

## Author

**Venkat Sai Pusuluri** | [GitHub](https://github.com/venkat-codes-ai)

# Roadmap

What is to be done or decided now, and nothing else: no history, no answers already settled. A step done is
removed, with the reason in the commit: what a later step needs to know of it is written on that step.

Each step names its model and effort, what it depends on, and how to tell that it is done. Every step also ends
with `bun run typecheck`, `bun run test`, `bun run lint` and `bunx dprint check` passing, and with the documents
that describe what it changed brought up to date (`AGENTS.md`, "Conventions").

## Next, in order

### Home's list: what needs attention at the top

**Model and effort.** Opus 5.5, `high`: an order that depends on the clock, a new kind of item in the list with
its own motion, and the rows' presence kept right through it.

**Depends on** no other step. The owner names the group first: "Kept long" is a working name.

**Why.** The owner opens the app and reads the top of the list, rarely all of it. What needs attention must be
there: what the calendar makes urgent, and what has been kept long and is near the end of its life. Today the list
is in date order, in SQL (`ORDER BY` in `src/infrastructure/storage/products.ts`). Commit 22780f09 turns a product
amber (`ExpiringSoon`) once less than `SOON_SHARE`, a quarter, of its life is left, at any hour. So amber means two
things, and a product amber by its share sits below plain rows, where nobody looks. The reference screen shows
about 6 rows above the FAB. Decided with the owner on 6 December 2026, after a review by Fable 5.2.

**Decisions.**

- **The pill's color is the calendar's alone.** `SOON_SHARE` leaves `Product.expirationStatus`, with its tests and
  its words in `docs/freshness.md` and `docs/dates.md`. Amber is 2 to `SOON_DAYS` days again.
- **A product kept long is a case of the domain.** More than `SOON_DAYS` days left, and no more than
  `min(28, a quarter of its life)` of them, counted in whole calendar days. It then changes at midnight, as the
  other cases do, and a row never changes group while it is watched. Without the cap of 28 days, a can kept for two
  years would rise six months early.
- **The order.** First, under no header: expired, today and tomorrow, 2 to `SOON_DAYS` days, by date. Then the
  group kept long, under its subheader, by date. Then "Later", under its subheader: the rest by date, then the
  products with no expiration. A product kept long has a plain sign, no pill: its place and its header say why it
  is high. No section for each pill's color: the pills already band them, and a header costs half a row.
- **The headers are Material's list subheaders**: not selectable, heard by TalkBack as headings. Shown only when
  their group has a row.
- **The order moves into the program.** The group depends on the clock: Products groups the rows the storage
  gives in date order. There is no status before the clock's first tick, so the list never reorders under the
  eye as the app opens.
- **The top app bar's subtitle counts what needs attention**: "6 due · 2 kept long" in place of "12 items", and
  "12 items" when nothing does. It stays in sight when the rows that need attention fill the first screen.
- **To try on the emulator, and the owner judges:** the ring's arc in `outline` with no track, 4.21:1 on the
  surface in both schemes. In the dark scheme a full ring in `primary` is the loudest mark of the list, on a fresh
  product.

**Tried and dropped** on 6 December 2026, on the emulator unless said:

- the pill's color by the share of life (green for the first half, amber for the next quarter, red after), not
  drawn: the color would contradict the text in the pill, red would last months on a product that keeps, and the
  share starts when the product is entered, so one entered near its day starts green;
- amber by the share (22780f09): two meanings for one color, and the rows it marks land low;
- the date's line in amber, not drawn: an amber that reads as text on the light surface is the brown the line
  already has, and the line's red means "Expired";
- a ring in the colors of the urgency, in place of the pill: less to see than a pill; a short arc gives the least
  color to the products most due; in the dark scheme a colored ring and a neutral one draw the time left in
  opposite ways;
- an arc of the time gone, which fills up: a full ring reads as good;
- two groups, with amber for the products kept long too: amber means two things again, and no word says why a row
  is high.

**How.** The list gains a kind of item, the header, in FlashList's data, with arriving and leaving motions of its
own; the rows' motions (`docs/motion.md`, "Home's rows") hold for the rows around it. No row gains a view, so a
fling costs what it did. `bun run fill-storage` gives every product the creation date of now, so none is ever kept
long: it gives them creation dates in the past too, so that the groups can be seen.

**Done when** the groups, the headers and the subtitle are seen on the emulator in both schemes and at 200% font,
with TalkBack hearing the headers as headings; the owner has judged the ring's arc; `docs/freshness.md`,
`docs/dates.md` and `docs/motion.md` say what is drawn.

## Any time

None of these holds the steps above up. One that waits for a step says so. Most come from a review of the whole
app: each names the fact it rests on, as the code had it on 4 December 2026. Check it again before working, and
where a step says "to check", the review did not.

None now.

## Parked

Set aside by the owner on 2 December 2026, for now. A parked step waits for the owner to take it up, and
is then written back under "Next, in order".

### Design: the app in the user's language

**Model and effort.** Fable 5.2, `high`: a design, whose steps are then written here, each with its own model.

**Depends on** no other step. The owner is asked first: which languages.

**Why.** The texts are English, literals in the views (about 65), in the crash screen, and one in the domain
(`'Undefined name'`, `fromSnapshot`). The order of a date's digits and the language Open Food Facts is
asked in follow the device. The models hold tags and values, never text, so the views are the only place the texts
are. The crash screen's detail is the cause's text, and is not translated.

**How.** The design decides:

- where the language comes from. A view is pure and cannot read it: it is a fact of the platform, read by a
  service and kept in the state. Android recreates the activity when the language changes, and the JavaScript keeps
  running;
- where the texts live, and how a view gets them;
- counts and plurals;
- `Day.format`, which writes in English whatever the device's language (the owner chose it on 5 December 2026,
  and it keeps one formatter for each set of options, which a language read at run time could not);
- the domain's `'Undefined name'`;
- how a test tells that a language lacks a text.

**Done when** `docs/localization.md` holds the decisions and the facts they rely on, checked; the steps that
implement it are written here; the owner has read it.

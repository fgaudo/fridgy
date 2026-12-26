# Design: how a product's expiration is drawn in Home's list

A row of Home's list (`src/app/children/home/`) is Material's two-line list item, 72dp at least. Read from its start:

- **the disc**, 40dp, with its ring, in a slot of 50dp: the product's category, 24dp, or the generic icon for a
  product with none (`categoryIcon`, `src/material/category-icon.tsx`). It is in the freshness's colors, and in
  `onSurface` on `surfaceContainerHighest` for a product that never expires;
- **the name**, `bodyLarge`, on one line, as wide as the time left leaves it;
- **under it, the date**, `bodyMedium` in `onSurfaceVariant`: `Expires Dec 8`, the short month. The year is added
  when it is not today's (`Expires Dec 8, 2027`). Once past it is `Expired Dec 4`, in `error`. A product that never
  expires has no date;
- **at the row's end, the time left**: a sign, `labelSmall`, centered on the row as the disc is, in a pill.

With a large font the date wraps under itself, and the row grows. A selected row draws its texts in
`onSecondaryContainer` and its disc as a check; its pill stays as it is. How the category came to the row is in
[`product-category.md`](product-category.md), "Home's row".

## The pill and the ring: the days left

The user asks the list which product to eat first. That answer is in days: the calendar's counts of
[`dates.md`](dates.md), which change at midnight only. The domain decides the case (`Product.expirationStatus`), and
Home tells apart only what it words (yesterday, today, tomorrow). `SOON_DAYS` is 3: a few days of a weekly shopping.

| `Product.ExpirationStatus` | Days left        | Group         | Disc and ring                           | Pill                         |
| -------------------------- | ---------------- | ------------- | --------------------------------------- | ---------------------------- |
| `Expired`                  | expired          | "Expired"     | `expired`, whole                        | `expired`, under `onExpired` |
| `ExpiringNow`              | 0 or 1           | "Due"         | `dueContainer`, `dueRing`               | neutral                      |
| `ExpiringSoon`             | 2 to `SOON_DAYS` | "Due"         | `dueContainer`, `dueRing`               | neutral                      |
| `GettingOld`               | more, see below  | "Getting old" | `gettingOldContainer`, `gettingOldRing` | neutral                      |
| `Fresh`                    | more             | "Fresh"       | `freshContainer`, `freshRing`           | neutral                      |
| none: no expiration date   | none             | "Fresh"       | neutral, none                           | none                         |

**A product is getting old by its freshness**: more than `SOON_DAYS` days left, and no more than `GETTING_OLD_SHARE`, a
quarter, of the days from its creation's day to its expiration day. Dried beans kept for a year are getting old three
months before their day: among their kind, the ones to use first, as the owner put it on 6 December 2026. A yogurt kept
for two weeks never is: the calendar marks it. The days are whole, in the device's zone, so a row never changes group
while it is watched. A cap of 28 days was dropped: a ham three quarters through its life sat in "Fresh".

**The group, the disc and the ring say the urgency**, as the owner asked on 6 December 2026: fresh is a green, getting
old an amber, due the error's red, since an expired product is an error
and one due nearly is. The arc is on a track of `secondaryContainer`, and an icon in the disc's `on` role. The
colors are made in `scripts/palette.ts`: Material's custom colors, the arc moved away from its track until it is 3:1 on
it, Material's minimum for a graphic. In the dark scheme the 2025 spec's
red container is dim beside the green and the amber: there the three share one tone, 65, and differ by hue alone. They are kept apart from the theme's accents, so that Home's FAB, in `primaryContainer`, means nothing of freshness.
Android's dynamic color is ignored, so they are drawn on surfaces that are known.
Tried and dropped on 6 December 2026: a dark red track under a light red arc, and a neutral disc, its arc in the
freshness's colors or in `primary` on `outlineVariant`.

| Disc and arc    | Light: icon on disc, arc on `#ffc884` | Dark: icon on disc, arc on `#855400` |
| --------------- | ------------------------------------- | ------------------------------------ |
| A product fresh | `#a4fd98`, 6.03:1; `#0f6a18`, 4.47:1  | `#5cb055`, 6.34:1; `#e1ffd7`, 5.97:1 |
| One due         | `#ff937e`, 6.05:1; `#ad2912`, 4.46:1  | `#ff7258`, 6.35:1; `#ff9783`, 3.06:1 |
| One getting old | `#f8be0f`, 6.07:1; `#745700`, 4.46:1  | `#c79600`, 6.35:1; `#ffce59`, 4.36:1 |

**The pill is red only for an expired product**, whose disc and whole ring are the same red. Every other pill is
`surfaceContainerHighest` under `onSurfaceVariant` (4.94:1 in the light scheme, 6.59:1 in the dark one), the same shape
at the same edge in every row. The expired pill's text is at least 4.5:1 on it, computed
from the generated resources on 6 December 2026:

| Pill      | Light: fill, text, on `#fff5ed` | Dark: fill, text, on `#180b00` |
| --------- | ------------------------------- | ------------------------------ |
| `expired` | `#ad2912`, 6.06:1, 6.30:1       | `#c33820`, 5.38:1, 3.60:1      |

The dark scheme's `error` is light, a tone of 65: an expired product there takes a deeper red under white.

**The color never follows the share of life left alone.** It once did, and disagreed with the text: a cheese good for ten
more days was red, a yogurt good through tomorrow orange, and the colors jumped from row to row.

## The order

The owner opens the app and reads the top of the list, rarely all of it: the reference screen shows about six rows
above the FAB. What needs attention is there, in groups, each in the order of the days, then the products with no
expiration:

1. **"Expired"**: apart from the ones still to eat, as the owner asked on 6 December 2026;
2. **"Due"**: today, tomorrow, and up to `SOON_DAYS` days;
3. **"Getting old"**;
4. **"Fresh"**: the rest, and stored data that is not a product. "Later" read oddly to the owner.

The storage gives the products in the order of their days, and Home puts them in their groups (`list.ts`): a group
depends on the time, which the storage does not know. The list comes with the time it was read at, so it is shown at once
with every status, and never reorders as the app opens. A list that changed is shown at the later of that time and the
one shown until then. The clock then ticks every 30 seconds while a product listed expires, and not otherwise: a tick
draws Home and its rows on the screen again.

Each group has its header while it has a row: Material's list subheader (`src/material/list-subheader.tsx`), with how
many products the group lists before its name, "2 Expired". It is `titleSmall` in `primary`, 16dp from the edge, 48dp
tall at least, heard by TalkBack as a heading, and not selectable. The top app bar's subtitle counts every product.

## The ring: the time in the fridge

The share of life left (`Product.freshness`) is worth seeing as what it measures: how much of its time in the fridge is
still ahead, since it starts at the product's creation, when it was entered in the app.

It is drawn as Material's determinate circular progress indicator around the disc (`src/material/product-disc.tsx`):

- the arc is the share still ahead, from twelve o'clock, clockwise, with round caps. It shrinks as the time passes, as a
  battery's gauge does: full is good;
- the track is kept. Without it a short arc read as a dash apart from the disc, with nothing to tell how much of the time
  was gone (tried on 6 December 2026);
- it is 3dp wide, 2dp off the disc, so the avatar's slot is 50dp in every row, ring or not, and the texts stay aligned;
- on an expired product it is whole, in `expired`: its time is over. A product just added has a ring almost whole too:
  the color tells them apart;
- there is none on one that never expires, nor on a selected row;
- the arc moves when the program reads the clock again, every 30 seconds, not on every frame;
- it has no gap between the arc and the track, which Material's expressive indicator has.

It is a view of the app's own (`CircularProgressView.kt`): a ring in SVG is a bitmap that the CPU draws for every row
nearing the screen (`docs/motion.md`, "The disc on the phone").

## The time left

A rough distance, beside the exact date: the date says when, the sign how soon. The count is rounded down, so the sign
never says more time than there is.

| Days to the expiration day | Sign                                    | Heard                    |
| -------------------------- | --------------------------------------- | ------------------------ |
| 0                          | `today`                                 | today                    |
| 1                          | `1d`                                    | tomorrow                 |
| 2 to 13                    | `2d` to `13d`                           | in 2 days                |
| 14 to 62                   | `2w` to `8w`, whole weeks               | in 2 weeks               |
| 63 to 729                  | `2mo` to `24mo`, whole spans of 30 days | in 2 months              |
| 730 or more                | `2y` and up, whole spans of 365 days    | in 2 years               |
| past                       | the same count, then `ago`: `1d ago`    | yesterday, 2 days ago, … |
| no expiration              | none                                    | no expiration            |

Each unit starts at two of it, so every count but a day's is 2 at least.

## A screen reader

TalkBack hears the words, never the sign: the name, the category's name, the date, the time left and, with a ring, "N%
of its time left". "Smoked salmon 3, Fish, Expires Dec 7, in 2 days, 100% of its time left". A product without a category
has no category read; one that never expires is its name, its category and "no expiration".

Heard on the emulator on 5 December 2026 ([`product-category.md`](product-category.md), "Verified, and not"), and not since
the pill for a product with a date. On 26 December 2026, a product that never expires, and a header with its count ("1
Fresh. Heading").

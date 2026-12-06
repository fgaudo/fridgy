# Design: how a product's expiration is drawn in Home's list

Decided on 2026-10-30; the row drawn around the category's icon on 5 December 2026
([`product-category.md`](product-category.md), "Home's row"), its time left in a pill on 6 December 2026. A row of
Home's list (`src/app/children/home/children/products/`) is Material's two-line list item, 72dp at least. Read from
its start:

- **the disc**, 40dp, with its ring, in a slot of 50dp: the product's category, 24dp, in `onSurface` on
  `surfaceContainerHighest`, or the generic icon for a product with none (`categoryIcon`,
  `src/material/category-icon.tsx`). It says nothing of the expiration: the ring does, below;
- **the name**, `bodyLarge`, on one line, as wide as the time left leaves it;
- **under it, the date**, `bodyMedium` in `onSurfaceVariant`: `Expires Dec 8`, the short month. The year is added
  when it is not today's (`Expires Dec 8, 2027`). Once past it is `Expired Dec 4`, in `error`. A product that never
  expires has no date;
- **at the row's end, the time left**: a sign, below, `labelSmall`, centered on the row as the disc is. While the
  product is due it is in a pill of the urgency's color; once it is far, or getting old, in a pill of the disc's
  color.

With a large font the date wraps under itself, and the row grows, its disc and its sign centered on it. A
selected row draws its texts in `onSecondaryContainer` and its disc as a check; its pill stays as it is.

Home's model gives each row its category, its date with whether to write the year, and the time left as a count of
days, weeks, months or years (`status.ts`). The view writes them.

## The pill: the days left

The user asks the list which product to eat first. That answer is in days, so the pill follows the days left: the
calendar's counts of `docs/dates.md`, which change at midnight only.

| `Product.ExpirationStatus` | Home's `ProductStatus`              | Days left        | Sign                         |
| -------------------------- | ----------------------------------- | ---------------- | ---------------------------- |
| `Expired`                  | `Stale`, `ExpiredYesterday`         | expired          | `expired`, under `onExpired` |
| `ExpiringNow`              | `ExpiringToday`, `ExpiringTomorrow` | 0 or 1           | `expiringNowContainer`       |
| `ExpiringSoon`             | `ExpiringSoon`                      | 2 to `SOON_DAYS` | `expiringSoonContainer`      |
| `GettingOld`               | `GettingOld`                        | more, see below  | `surfaceContainerHighest`    |
| `Fresh`                    | `Fresh`                             | more             | `surfaceContainerHighest`    |
| none: no expiration date   | `Everlasting`                       | none             | none                         |

The domain decides the case: `Product.expirationStatus`, in `src/domain/product.ts`, from today, the product's
creation and its expiration day. `SOON_DAYS` is 3 there: a few days of a weekly shopping. Home tells apart only what it
words (yesterday, today, tomorrow).

A product kept long is getting old: more than `SOON_DAYS` days left, and no more than `GETTING_OLD_DAYS`, 28, nor
`GETTING_OLD_SHARE`, a quarter, of the days from its creation's day to its expiration day. Dried beans kept for a year
are getting old four weeks before their day; a yogurt kept for two weeks never is, the calendar marks it; a can kept
for two years is, four weeks before its day, and not six months before. The days are whole, counted in the device's
zone as the others: a product turns old at midnight, and a row never changes group while it is watched. Its pill is
the generic one: its place in the list and its group's header say why it is high ("The order", below). Amber is the
calendar's alone, so that it keeps one meaning.

The urgency is the loudest thing in the row, so it is an area of saturated color, which the eye finds before it
reads: a pill, as Material's badges and chips are. A product far from its day asks nothing, so its pill is the
disc's own color, `surfaceContainerHighest` under `onSurfaceVariant` (4.94:1 in the light scheme, 6.59:1 in the
dark one), and the saturated colors stay on the rows that need them. Every sign is then the same shape, at the same
edge, as the owner asked on 6 December 2026. The pill wraps the text that says the same thing, so the color and the
words cannot disagree.

The pill's colors are Material's custom colors, made in `scripts/palette.ts`: `expiringSoon` from an amber,
`expiringNow` and `expired` from the error's red. A role of the theme would carry freshness wherever it is drawn:
Home's FAB would be the color of a product expiring soon. So the theme's roles mean nothing of freshness, and the
amber is apart from the theme's orange. The error's red is shared on purpose: an expired product is an error.
Android's dynamic color is ignored, so these colors are drawn on surfaces that are known.

Each pill's text is at least 4.5:1 on its fill, and the pill due now is never dimmer than the one due soon, measured
on the surface. Computed from the generated resources on 6 December 2026:

| Pill                    | Light: fill, text, on `#fff5ed` | Dark: fill, text, on `#180b00` |
| ----------------------- | ------------------------------- | ------------------------------ |
| `expired`               | `#ad2912`, 6.06:1, 6.30:1       | `#c33820`, 5.38:1, 3.60:1      |
| `expiringNowContainer`  | `#ff937e`, 6.05:1, 2.01:1       | `#ff7258`, 6.35:1, 7.18:1      |
| `expiringSoonContainer` | `#f8be0f`, 6.07:1, 1.58:1       | `#c79600`, 6.35:1, 7.17:1      |

In the light scheme the containers are Material's. In the dark scheme Material's 2025 containers keep the tone of
their hue: the amber light, the red dim (2.40:1), so the pill due now was the dimmest. There the
containers share one tone, 65, and differ by hue alone, under text of tone 10. The dark scheme's `error` has that tone
too, so an expired product there takes a deeper red under white, as the light scheme's solid error is: an expired
pill is never mistaken for one due today.

The color once followed the share of life left. That made the color and the text disagree: a cheese bought three
months ago and good for ten more days was red, a yogurt bought yesterday and good through tomorrow was orange. In a
list sorted by expiration, the colors jumped from row to row. Amber by the share, for the products kept long, gave
one color two meanings, and the rows it marked stayed low in the list, where nobody looks.

## The order

The owner opens the app and reads the top of the list, rarely all of it: the reference screen shows about six rows
above the FAB. What needs attention is there, in groups, each in the order of the days, then the products with no
expiration:

1. **"Due"**: expired, today and tomorrow, and 2 to `SOON_DAYS` days;
2. **"Getting old"**: the products getting old, above;
3. **"Fresh"**: the rest, and stored data that is not a product. "Later" read oddly to the owner, the more so after
   a count.

The storage gives the products in the order of their days (`ORDER BY` in `src/infrastructure/storage/products.ts`),
and Home's `Products` puts them in their groups (`list.ts`): a group depends on the time, which the storage does not
know. There is no status before the clock's first tick, so the list is shown only once it has one, and never
reorders under the eye as the app opens.

Each group has its header, Material's list subheader (`src/material/list-subheader.tsx`), with how many products
the group lists before its name: "3 Due", "5 Getting old", "30 Fresh". It is `titleSmall` in `primary`, 16dp from
the edge, 48dp tall at least, heard by TalkBack as a heading, and not selectable. It is shown only while its group has
a row, and arrives and leaves with it as a row does (`docs/motion.md`, "Home's rows"); leaving, it still counts the
rows that leave with it. The top app bar's subtitle counts every product, "38 items", and the headers what each
group holds.

Seen on the emulator (API 37, the reference screen) on 6 December 2026, with `bun run fill-storage`, before the
first group had a header and the headers their counts: the groups and their headers in both schemes and at 200% font;
TalkBack 17 hearing "Getting old. Heading", then the group's first row; a header closing with its group's last row
deleted, and opening with it put back.

## The ring: the time in the fridge

The share of life left (`Product.freshness`) is still worth seeing, as what it really measures. Its start is the
product's creation, when it was entered in the app, not when it was made. So it tells how much of its time in the
fridge is still ahead: dried beans two weeks from the end of a year have an almost empty ring.

It is drawn as Material's determinate circular progress indicator around the disc (`src/material/product-disc.tsx`):

- the arc is the share still ahead, from twelve o'clock, clockwise, with round caps. It shrinks as the time passes,
  as a battery's gauge does: full is good;
- the arc is in `primary`, Material's, and the track in `outlineVariant`. Material's track, `secondaryContainer`, is
  1.11:1 on the disc in the light scheme, and the ring read as the disc's edge; `outlineVariant` is 1.65:1 on it in
  both schemes. The arc is at least 3:1 on the track, Material's minimum for a graphic: 3.02:1 in the light scheme,
  4.66:1 in the dark one;
- the track is kept. An arc in `outline` with no track, 4.21:1 on the surface in both schemes, was tried on the
  emulator on 6 December 2026, and the owner kept the ring as it is: a short arc read as a dash apart from the disc,
  with nothing to tell how much of the time was gone;
- it says nothing of the urgency, which the pill says. A ring in the colors of the urgency gives the least color to
  the products most due, whose arc is the shortest;
- it is 3dp wide, 2dp off the 40dp disc, so the avatar's slot is 50dp in every row, ring or not, and the texts of
  the rows stay aligned. The row stays 72dp;
- on an expired product it is whole, in `expired`, the red of its pill (6.30:1 on the surface in the light scheme,
  3.60:1 in the dark one): its time is over, and the owner asked for the red on 6 December 2026. A product just added has a ring
  almost whole too: the color tells them apart;
- there is none on one that never expires, and on a selected row, whose disc turns into a check.

The arc moves when the program reads the clock again, every 30 seconds, not on every frame.

The ring is a view of the app's own, which Android draws (`CircularProgressView.kt`): the track, and the arc on it
with the round caps of Material's indicator. A ring in SVG (`react-native-svg`) is a bitmap that the CPU draws for
every row nearing the screen, which a fling pays (`docs/motion.md`, "The disc on the phone"). It has no gap between the arc and the track, which
Material's expressive indicator has.

## The time left

A rough distance, beside the exact date: the date says when, the sign how soon. The count is rounded down, so the sign never says more time than there is.
The days are the calendar's, as [`dates.md`](dates.md) counts them.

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

Each unit starts at two of it, so every count but a day's is 2 at least, and a day's is 1 only tomorrow and
yesterday, which are words of their own.

## A screen reader

TalkBack hears the words, never the sign: the name, the category's name, the date, the time left and, with a ring,
"N% of its time left". "Smoked salmon 3, Fish, Expires Dec 7, in 2 days, 100% of its time left". A product without a category
has no category read; one that never expires is its name, its category and "no expiration".

Seen on the emulator on 5 December 2026, as [`product-category.md`](product-category.md) tells ("Verified, and
not"). The pill changed none of these words, and was not heard again.

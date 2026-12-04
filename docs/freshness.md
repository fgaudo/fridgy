# Design: how a product's expiration is drawn in Home's list

Decided on 2026-10-30. A row of Home's list (`src/app/children/home/children/products/`) leads with a disc that
shows the expiration day. The disc's color and a ring around it tell two different things.

## The disc: the days left

The user asks the list which product to eat first. That answer is in days, the days the disc shows, so the disc's
color follows the days left. It follows the calendar's counts of `docs/dates.md`, which change at midnight only.

| `Product.ExpirationStatus` | Home's `ProductStatus`              | Days left        | Disc                                     |
| -------------------------- | ----------------------------------- | ---------------- | ---------------------------------------- |
| `Expired`                  | `Stale`, `ExpiredYesterday`         | expired          | `error`, under `onError`                 |
| `ExpiringNow`              | `ExpiringToday`, `ExpiringTomorrow` | 0 or 1           | `errorContainer`                         |
| `ExpiringSoon`             | `ExpiringSoon`                      | 2 to `SOON_DAYS` | `expiringSoonContainer`                  |
| `Fresh`                    | `Fresh`                             | more             | `freshContainer`                         |
| none: no expiration date   | `Everlasting`                       | none             | `surfaceContainerHighest`, with a ∞ sign |

The domain decides the case: `Product.expirationStatus`, in `src/domain/product.ts`, from today and the expiration
day. `SOON_DAYS` is 3 there: a few days of a weekly shopping. Home tells apart only what it words (yesterday, today,
tomorrow). The fridge of AddProducts colors the disc of a product entering it by the same status
(`docs/product-flight.md`). Each view maps its case to the disc's own (`Disc`, `Urgency`, in
`src/material/product-disc.tsx`), which holds the colors.

`fresh` and `expiringSoon` are Material's custom colors, made in `scripts/palette.ts` from the green and the
orange of the app's first palette. Until 4 December 2026 the discs took the theme's tertiary and primary, which the
green and the orange were forced into. A role of the theme then meant freshness everywhere it was drawn: "Scan" was
the green of a fresh product, Home's FAB the orange of one expiring soon. Custom colors keep the meaning on the
discs. The theme's tertiary is Material's own again, and the error's roles keep theirs, which an expired product
shares on purpose.

An expired product takes the error's solid role, louder than the container of a product about to expire. Its
supporting text ("Expired 5 days ago") is in `error` too.

The color once followed the share of life left. That made the color and the text disagree: a cheese bought three
months ago and good for ten more days was red, a yogurt bought yesterday and good through tomorrow was orange. In a
list sorted by expiration, the colors jumped from row to row.

## The ring: the time in the fridge

The share of life left (`Product.freshness`) is still worth seeing, as what it really measures. Its start is the
product's creation, when it was entered in the app, not when it was made. So it tells how much of its time in the
fridge is still ahead.

It is drawn as Material's determinate circular progress indicator around the disc:

- the arc is the share still ahead, from twelve o'clock, clockwise, with round caps. It shrinks as the time passes;
- the arc is in the solid role of the disc's container (`error`, `expiringSoon`, `fresh`), the track in
  `secondaryContainer`, Material's;
- it is 3dp wide, 2dp off the 40dp disc, so the avatar's slot is 50dp in every row, ring or not, and the texts of
  the rows stay aligned. The row stays 72dp;
- there is none on an expired product (its time is over, the solid disc says it), on one that never expires, and
  on a selected row, whose disc turns into a check.

The ring and the disc disagree on purpose. A green disc with an almost empty ring is a product with time ahead that
has been in the fridge for a long while; a red disc with a half ring was bought recently and expires soon.

The arc moves when the program reads the clock again, every 30 seconds, not on every frame.

TalkBack reads a row as its name, its supporting text and, with a ring, "N% of its time left".

The ring is drawn with `react-native-svg`, for the round caps of Material's indicator. It has no gap between the
arc and the track, which Material's expressive indicator has.

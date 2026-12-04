# Design: how a product's expiration is drawn in Home's list

Decided on 2026-10-30. A row of Home's list (`src/app/children/home/children/products/`) leads with a disc that
shows the expiration day. The disc's color and a ring around it tell two different things.

## The disc: the days left

The user asks the list which product to eat first. That answer is in days, the days the disc shows, so the disc's
color follows the days left. It follows the calendar's counts of `docs/dates.md`, which change at midnight only.

| `Product.ExpirationStatus` | Home's `ProductStatus`              | Days left        | Disc                                     |
| -------------------------- | ----------------------------------- | ---------------- | ---------------------------------------- |
| `Expired`                  | `Stale`, `ExpiredYesterday`         | expired          | `expired`, under `onExpired`             |
| `ExpiringNow`              | `ExpiringToday`, `ExpiringTomorrow` | 0 or 1           | `expiringNowContainer`                   |
| `ExpiringSoon`             | `ExpiringSoon`                      | 2 to `SOON_DAYS` | `expiringSoonContainer`                  |
| `Fresh`                    | `Fresh`                             | more             | `freshContainer`                         |
| none: no expiration date   | `Everlasting`                       | none             | `surfaceContainerHighest`, with a ∞ sign |

The domain decides the case: `Product.expirationStatus`, in `src/domain/product.ts`, from today and the expiration
day. `SOON_DAYS` is 3 there: a few days of a weekly shopping. Home tells apart only what it words (yesterday, today,
tomorrow). The fridge of AddProducts colors the disc of a product entering it by the same status
(`docs/product-flight.md`). Each view maps its case to the disc's own (`Disc`, `Urgency`, in
`src/material/product-disc.tsx`), which holds the colors.

The disc's colors are Material's custom colors, made in `scripts/palette.ts`: `fresh` from a green, `expiringSoon`
from an amber, `expiringNow` and `expired` from the error's red. A role of the theme would carry freshness wherever it
is drawn: Home's FAB would be the color of a product expiring soon. So the theme's roles mean nothing of freshness,
and the amber is apart from the theme's orange. The error's red is shared on purpose: an expired product is an error.
Android's dynamic color is ignored, so these colors are drawn on surfaces that are known.

The colors are a traffic light: green, amber, red. The disc due now is never the dimmest, measured as its contrast on
the surface, computed from the generated resources on 4 December 2026:

| Disc           | Light, on `#fff5ed` | Dark, on `#180b00` |
| -------------- | ------------------- | ------------------ |
| `expiringNow`  | `#ff937e`, 2.01:1   | `#ff7258`, 7.18:1  |
| `expiringSoon` | `#f8be0f`, 1.58:1   | `#c79600`, 7.17:1  |
| `fresh`        | `#a4fd98`, 1.14:1   | `#5cb055`, 7.17:1  |
| `expired`      | `#ad2912`, 6.30:1   | `#c33820`, 3.60:1  |

In the light scheme the containers are Material's. In the dark scheme Material's 2025 containers keep the tone of
their hue: the green and the amber light, the red dim (2.40:1), so the disc due now was the dimmest. There the three
containers share one tone, 65, and differ by hue alone, under text of tone 10 (6.3:1). The dark scheme's `error` has
that tone too, so an expired product there takes a deeper red under white (5.38:1), as the light scheme's solid error
is. Its text says "Expired" too, and it has no ring.

An expired product's disc is louder than the container of a product about to expire. Its supporting text ("Expired 5
days ago") is in `error`.

The color once followed the share of life left. That made the color and the text disagree: a cheese bought three
months ago and good for ten more days was red, a yogurt bought yesterday and good through tomorrow was orange. In a
list sorted by expiration, the colors jumped from row to row.

## The ring: the time in the fridge

The share of life left (`Product.freshness`) is still worth seeing, as what it really measures. Its start is the
product's creation, when it was entered in the app, not when it was made. So it tells how much of its time in the
fridge is still ahead.

It is drawn as Material's determinate circular progress indicator around the disc:

- the arc is the share still ahead, from twelve o'clock, clockwise, with round caps. It shrinks as the time passes;
- the arc is in the solid role of the disc's container (`expiringNow`, `expiringSoon`, `fresh`), the track in
  `secondaryContainer`, Material's. Each arc is at least 3:1 on the track, Material's minimum for a graphic:
  `scripts/palette.ts` moves a solid role off the track's tone until it is. Only the dark red moves, to `#ff9783`
  (3.06:1); the others are 4.36:1 or more;
- it is 3dp wide, 2dp off the 40dp disc, so the avatar's slot is 50dp in every row, ring or not, and the texts of
  the rows stay aligned. The row stays 72dp;
- there is none on an expired product (its time is over, the solid disc says it), on one that never expires, and
  on a selected row, whose disc turns into a check.

The ring and the disc disagree on purpose. A green disc with an almost empty ring is a product with time ahead that
has been in the fridge for a long while; a red disc with a half ring was bought recently and expires soon.

The arc moves when the program reads the clock again, every 30 seconds, not on every frame.

TalkBack reads a row as its name, its supporting text and, with a ring, "N% of its time left".

The ring is a view of the app's own, which Android draws (`CircularProgressView.kt`): the track, and the arc on it
with the round caps of Material's indicator. A ring in SVG (`react-native-svg`) is a bitmap that the CPU draws for
every row nearing the screen, which a fling pays (`docs/motion.md`, "The disc on the phone"). It has no gap between the arc and the track, which
Material's expressive indicator has.

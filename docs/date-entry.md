# Design: the date entry

How the date is drawn on the page that adds products and on the page that edits one. Both declare the date's program,
`src/app/programs/expiration/`, whose view gives two pieces, the result (with "Expires on") and the keypad (with the
digits). `formPage` (`src/material/form-page.tsx`) places them. [`edit-product.md`](edit-product.md) tells the program,
its states and its rules; [`add-products.md`](add-products.md), "On the reference", the sizes. Decided with the owner on
3 December 2026, from mockups and from tries on their phone.

## The page

Read from the top: the app bar; the name's field; the cluster, "Expires on" over the date; the panel, with the digits as
typed, the keypad and the page's dock under it.

Every size is a Material one, the same on every screen: the reference fits it with no scroll, and a smaller screen or a
larger font scrolls, the dock staying in sight. What a taller screen adds goes first between the name and the cluster,
from 16dp up to 32dp, and the rest centers the two between the app bar and the panel, 12dp over it at least.

"Expires on" is `titleSmall` in `onSurface`: it heads the date's section. In `labelMedium` and `onSurfaceVariant` it
read as a second supporting line under the name's; in `primary`, the owner dropped it.

### The date

What the digits mean, on one line across the page: the days proposed as toggles side by side, or what would be kept when
none is, as the chosen toggle alone.

- **Each day proposed is a toggle**, Material's medium outlined toggle button (56dp, `titleMedium`), half the line, in
  Material's connected button group: 2dp apart, the inner corners at 8dp, the outer ones round, and the chosen toggle
  round all over (`motion.md`, "The date entry"). A lone day is a button alone, round. Its sides are 16dp, a small
  button's: medium's 24dp wrapped `Jan 25, 2027` onto two lines on the reference.
- **It is spelled out**, the month's short name and the year in four digits, in the order in use: `12 Dec 2026`,
  `Dec 12, 2026`, `2026 Dec 12`. Numbers alone (`12 / 12 / 26`) do not say which part is the day. What was typed is in
  the darker tone, what the day adds in the lighter one, part by part:
  - **the day**, digit by digit, as typed (`03` shows `03`, `3` shows `3`), then the digit a day begun adds (`1`, then
    `0`);
  - **the month**, typed only when its digits were typed whole; inferred or begun, added;
  - **the year**: its century always added; of its last two digits, those typed are typed;
  - **the separators** are added.
- **Which days** (`DigitDateEntry.offered`):
  - **one or two digits alone are the part the order writes first** of the day and the month, as a date is copied from a
    label (`DigitDates.datesOf`). In `DMY`, a day: the next such day on or after today (`1`, January 1, on December 3).
    In `MDY` and `YMD`, a month: today in this month, else the 1st of its next (`12` is today, December 3; `5` is May
    1). Someone reading `12/03` on an American label types `12` and sees December, not the 12th;
  - **two where the digits read as a day and a month either way, neither with a year**: `12` (in `DMY`, the 12th or
    February 1; in `MDY`, December or January 2), `112` (February 11 or December 1). The nearer comes first, chosen
    already; a tap picks the other;
  - **otherwise the nearest day the digits name, chosen already**, so that the fewest taps add it: `1212` is December
    12, not February 1, 2012;
  - **then the nearest other day that more digits would name, cut another way** (`DigitDates.nearestBegun`), but not the
    day named with other parts inferred (`4`, the 4th, does not offer January 4), nor a day whose year is begun. On
    December 3, 2026: in `DMY`, `1` offers January 1 and December 10 (`1▒`), `3` December 3 and 30, `10` December 10 and
    January 1 (`1/0▒`), `121` January 12 and December 12 (`12/1▒`); in `MDY`, `1` offers January 1 and today (month
    `1▒`), `120` January 20 and today, `51` May 1 and May 10; in `YMD`, `26` offers February 6 and today (`26`, the year
    typed whole). The day named stays first and chosen;
  - **while they name none, the nearest day ahead that more digits would**, chosen (`DigitDates.nearestCompletion`):
    `344` shows `3 Apr 2040`, its year begun, and "Add" adds it; `12124` shows `12 Dec 2040`.
  - No reading has to be offered for its day to be reachable: six digits always read one way, so every day allowed can
    be typed whole. In 2099, `1201` shows January 12, 2100, and February 1, 2101 is typed `010201`.
- **A year is typed in two digits**, and only so: a date is six digits at most (`DDMMYY`). They name the year that ends
  in them from 50 years before today's to 49 after: in 2026, `27` is 2027 and `76` is 1976; in 2099, `01` is 2101. The
  window slides with today, so a year can always be typed. A past year is ruled out by the days the page allows, not by
  the window.
- **The tones.** The weight tells the typed digits (700) from the added (500) in every state, so that the text keeps its
  width when a toggle is chosen:
  - **a toggle not chosen** is outlined (`outlineVariant`) on the surface: typed in `onSurface`, added in
    `onSurfaceVariant` (6.3:1 on the light surface, 8.4:1 on the dark). `outline` is only 4.2:1 there, under the 4.5:1
    text needs;
  - **the chosen toggle** is Material's selected filled toggle: `primary`, the color of "Add", which commits it, with
    both tones in `onPrimary` (6.1:1). No role on `primary` reads at 4.5:1 and stands apart from `onPrimary`. Filled
    with `surfaceContainerHighest` it was hardly seen in the dark scheme, and with `primaryFixed` it was 2.1:1 on the
    light surface, under the 3:1 a state needs;
  - **while the date is locked**, both tones are `disabledContent`, and the chosen toggle is filled with
    `disabledContainer`.
- **The chosen toggle stays enabled**: a tap on it shows its ripple and changes nothing. Disabled at the release that
  chose it, it cut its ripple short.
- **No digits read "No expiration"**, on both pages, drawn as the chosen toggle alone, not pressed: it is what "Add" or
  "Save" keeps. The order is shown by its key, and how to type a date by the hint over the keys. The placeholders,
  `DD / MM / YY`, dimmer, stay while the digits name no day yet.
- **No day possible**: "Not an upcoming date", in the error's color. Typing cannot reach it; the time passing can.
- **One line, always 56dp**, so that nothing moves as a second day comes or goes. One day, or "No expiration", takes the
  first half; the placeholders and the error the whole line. At a large font the line grows, and the column scrolls.
- **Edit product, the stored date untouched** (`Kept`): the date spelled out, "3 Feb 2027", or "No expiration", as the
  chosen toggle alone, not pressed; the digits' line says "Type a new date to change it". A digit begins a new date, and
  the backspace, pressed or held, removes the stored date, whose digits were never seen.
- **While the page that adds products waits, the date is held** and keeps its look, so that nothing flashes
  (`add-products.md`, "The program").

### The digits

On the panel, centered over the keys (`titleLarge`): the digits as typed, never cut, since how they read is the date's.
Before the first, the hint of how to type a date in the order in use.

**A digit that leads to no date is not taken**: its key is off where neither it nor any digits after it can name a day
the product may expire on (`DigitDates.canComplete`). Typing never ends on an error.

### The panel

- **The whole width**, in `surfaceContainer`, its top corners `extraLarge`, its color continuing under the navigation
  bar, its padding 16dp. The page is two `SafeAreaView`s: the outer one keeps the bottom edge (the `views` skill,
  "Messages") and takes the panel's color; the inner one keeps the other edges on the surface's color, and holds the
  frame absolute positions are measured from.
- **The keypad**: Material's medium buttons, 56dp, `1` to `9`; bottom row, the order's key, `0`, the backspace.
- **The order's key** is labelled with the order in use as placeholders (`DD/MM/YY`), in `secondaryContainer`, a
  function key as on a calculator. Its label keeps its 14sp whatever the font size: at 200% it would not fit the key. A
  press asks for the next order, `DMY`, `MDY`, `YMD` and round, and the date is read in it once it is kept
  (`edit-product.md`, "The date order's setting"). The default is the device's locale's.
- **A change of order clears the digits typed**: in another order they may name another valid day, which the user would
  not notice. The stored date untouched stays: it is spelled out.
- **The backspace** erases the last digit; held, it clears them all.
- **Each key follows its own finger, and takes its press as the finger lands**, as a phone's dialer does. Typed fast
  with two fingers, the second lands before the first has lifted. React Native's `Pressable` follows one touch at a
  time, and lost a digit; Gesture Handler's `Touchable` follows its own, once it is not `exclusive`. A screen reader's
  double tap is the keys' `activate` action. The days to pick act on release, and are exclusive: they are not typed in a
  run.

### On other screens

- **Taller than the reference**: the same sizes, and the room as "The page" says.
- **Wider than a phone**: the content at most 480dp wide, centered; the panel's color reaches both edges (the
  `android-release` skill, "Supported screen sizes").

## Ruled out

- **A layout for each size of screen**: every phone upright is one window class of Material's, and the view would need
  the window's size in its view model.
- **Sizes that grow with the screen**, tried: to fit the reference they were made smaller than Material's, and the
  growth took nested flex rules that Yoga measured inconsistently. What does not fit the reference is rethought, not
  shrunk.
- **The cluster centered between the name and the panel**, or **the name and the cluster sitting on the panel**, both
  tried: the first floated apart from both, the second left a taller screen's whole height under the app bar.
- **An element added to fill the room**, such as a preview of the disc: on the reference it would have to vanish, and
  what can vanish was not needed. **Decorating the background**: not Material, and reads as filler.
- **The order in the app bar's overflow menu**: hidden. **On the label's line** (`Expires on · DD/MM/YY ⇄`): the owner
  did not like it. **Above the digits**, or as a segmented button: a row the reference has no room for.
- **"No expiration" large** (`headlineLarge`), across the line: it read as a title, too loud for a value (the owner).
- **The digits as the display, with the placeholders of the parts still missing** (`15 / MM / YY`): digits that read two
  ways have no one cut.
- **Two digits a part** (`0304` for April 3): one reading for every count of digits, but more taps for the dates typed
  most.
- **A year of this century** (`2000 + YY`): from 2100 on, no date with a year could be typed.

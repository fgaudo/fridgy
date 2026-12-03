# Design: the date entry, redrawn

Decided with the owner on 3 December 2026, from mockups at 320×640dp, 384×777dp and 412×843dp between the system
bars, and implemented the same day; the date shown as toggles, and the digits on the panel, decided with the owner
the same day on the phone, after the first try (see "Ruled out"). It changes the second step of `add-products` and
the page that edits a product, which both draw the date's program, `src/app/programs/expiration/`: its view gives
two pieces, the result (with "Expires on") and the keypad (with the digits), which each page places. What
[`edit-product.md`](edit-product.md) decides of the program, its states and its rules stands, but for what this
document changes.

## Why

On the owner's phone (a Galaxy S21, 384×777dp between the bars) both pages showed a gap of about 145dp between the
date's chips and the keypad. On the reference screen (`android-release` skill) the same column fits with about 10dp
to spare: the gap is exactly the height a common phone has beyond the reference. The column above the keypad was a
form of four small controls (the order's segmented button, an outlined field, the strip, the name), cramped on the
reference and adrift on a taller screen.

## The page

Both pages, read from the top:

1. **The app bar**, as today: 64dp, the title "Add products" or "Edit product".
2. **Edit product only: the name's field**, as today, at the top of the column.
3. **The cluster**, centered in the room between the app bar and the panel.
4. **The panel**: the digits as typed, the keypad, and the page's filled button ("Add", "Save") under it.

### The cluster

Pairs of a label and a value, on the room's left edge, the block centered between the app bar and the panel:

- **Add products**: "Product" over the name, then 16dp, then "Expires on" over the date. The name is
  `headlineSmall` (24/32), on one line, cut with an ellipsis past the page's width.
- **Edit product**: "Expires on" over the date. The name is the field above.
- **The labels** are `labelMedium` in `onSurfaceVariant`, both alike. Not `primary`: tried and dropped by the owner.
- **Optical centering.** The block is centered between the bottom of the title's text and the panel's top, not
  between the bar's edge and the panel: the bar holds 18dp under its title's line (64dp, a 28dp line centered).
  The room's bottom padding is 18dp more than its top.

### The date

What the digits mean, large (40sp, `adjustsFontSizeToFit` on one line, never grown to fill the width), across the
room:

- **Each day proposed is a toggle**, Material's outlined toggle scaled to the date it holds, as numbers in the
  order in use: `12 / 12 / 26`, `01 / 02 / 27`. The digits typed are in `onSurface`, those inferred (a year, a month
  for a day alone, the rest of a part begun) in `onSurfaceVariant`, so that the toggle says what was typed and what
  was not. Every part is two digits, the year too; a part typed whole in one digit shows its zero as typed.
- **Which days** (`DigitDateEntry.offered`, decided with the owner on 3 December 2026):
  - **two only where the digits read as a day and a month either way, neither with a year**: `12` (the 12th or
    February 1), `112` (December 1 or February 11). Neither is chosen until a tap picks one, and "Add" waits;
  - **otherwise the nearest day the digits name, chosen already**, so that the fewest taps add it: `1212` is
    December 12, not February 1, 2012. A single digit names the next such day of the month (`1`, the 1st);
  - **then, where the part typed last is a day or a month of one digit, the day that part begins**: the nearest day
    allowed that the same cut names with that part made two digits, beginning with that digit
    (`DigitDates.nearestBegun`). On December 3, 2026, `1` offers January 1 and December 10 (`1▒`), `3` December 3
    and 30, `121` January 12 and December 12 (`12/1▒`). Nothing is added where no day begins so (`4`: no day 40 to
    49), nor where the part typed last is two digits (`10` is the 10th; `1/0▒` would be another cut). The day named
    stays first and chosen, so the chosen toggle does not move and "Add" adds it; a tap picks the day begun;
  - **while they name none, the nearest day ahead that more digits would**, chosen
    (`DigitDates.nearestCompletion`): `344` shows `03 / 04 / 40`, its `0` inferred, and "Add" adds April 3, 2040;
    `12124` shows `12 / 12 / 40`.
  - **No reading has to be offered for its day to be reachable.** Six digits (`DDMMYY`) always read one way, so
    every day allowed can be typed whole; the shorter forms are shortcuts. In 2099, `1201` shows January 12, 2100,
    and February 1, 2101 is typed `010201`.
- **A year is typed in two digits**, and only so: a date is six digits at most (`DDMMYY`). The two digits name the
  year that ends in them from 50 years before today's year to 49 after it: in 2026, `27` is 2027, `12` is 2012 and
  `76` is 1976; in 2099, `01` is 2101. The window slides with today, so a year can always be typed, and the year
  looks the same wherever it is shown, typed or inferred. A past year is ruled out by the days the page allows, not
  by the window: the page that edits a product still takes one, to correct a typo. Decided with the owner on
  3 December 2026. The stored date spelled out in Edit keeps its four, as text.
- **The chosen toggle** has the container `surfaceContainerHighest`, its text as when it is not. Measured on both
  schemes: the digits typed at 9.9:1 at the least on it, those inferred at 4.9:1, on it as on the surface.
  `secondaryContainer`, tried first, left the inferred digits at 1.4:1 in the dark scheme.
- **No digits**: the order's placeholders, `DD / MM / YY`, dimmer, where the first toggle would be, not pressable.
  But no digits on a stored product read "No expiration": it is saved never expiring, as the untouched date of a
  product that never had one shows.
- **No day possible**: "Not an upcoming date", in the error's color. Typing cannot reach it (see "The digits");
  the time passing can.
- **Room for two, always**: the area is as tall as "Expires on" and two toggles, so nothing moves as a second day
  comes or goes. One day, the placeholders or the error take the first place.
- **Edit product, the stored date untouched** (`Kept`): the date spelled out, "3 Feb 2027", or "No expiration", in
  the first place, not a toggle; the digits' line says "Type a new date to change it". The first key starts a new
  date: a digit begins it, and the backspace, pressed or held, removes the stored date, whose digits were never seen.
- **Text, not a control**, but for the toggles: the date keeps its colors while the page's form is locked (a product
  added, saved), so nothing flashes for the frame or two of an add.

### The digits

On the panel, centered over the keys, small (`titleLarge`): the digits as typed, never cut, since how they read is
the date's. Before the first, the hint of how to type a date in the order in use. A backspace erases a digit that
is seen.

- **A digit that leads to no date is not taken**: its key is off where neither it nor any digits after it can name
  a day the product may expire on (`DigitDates.canComplete`). Typing never ends on an error; a key is off, as past
  a date's longest.

### The panel

- **The whole width**, in `surfaceContainer`, its top corners `extraLarge`, and its color continues under the
  navigation bar. The page is two `SafeAreaView`s: the outer one keeps the bottom edge (the keyboard's inset or the
  navigation bar's, the `views` skill's "maximum") and takes the panel's color while the panel is drawn; the inner
  one keeps the other edges on the surface's color, and holds the frame that absolute positions are measured from.
  On the first step of `add-products` the bottom stays the surface's color.
- **The keys grow on a taller screen**: 56dp on the reference, up to 80dp. Of the height beyond the reference, two
  thirds go to the panel until its keys reach 80dp, one third to the cluster's room, and the rest to the room once
  the keys are at their largest: about 24dp above and below the cluster on the owner's phone, 55dp on a 412×843dp
  phone. A larger key is the one use of the room that helps.
- **The keypad**: `1` to `9`; bottom row, the order's key, `0`, the backspace.
  - **The order's key** is labelled with the order in use as placeholders (`DD/MM/YY`), in `secondaryContainer`,
    a function key as on a calculator. The label keeps its 14sp whatever the font size: at 200% it would not fit
    the key, and the date shows the same placeholders, which grow. A press reads the digits in the next order, `DMY`, `MDY`, `YMD` and round,
    and keeps it, as the segmented button did. It replaces the segmented button: the order is chosen once (its
    default is the device's locale, `src/infrastructure/storage/date-order.ts`), and the button took a row of every
    date entry.
  - **A change of order clears the digits typed.** Read in another order, digits may name another valid day, which
    the user would not notice. The stored date untouched stays: it is spelled out, so the order does not change
    what is seen.
  - **The backspace** erases the last digit; held, it clears them all. The clear key is gone: the order's key took
    its place.
- **The button** is docked under the keypad, on the panel's color, as today. With the keyboard open (Edit's name),
  the column scrolls under it, the panel's color continuing.

### On other screens

- **The reference** (320×640dp) does not fit: with the room for two dates and the digits' line, the column scrolls
  about one row of keys (seen in the emulator), and the button stays docked. Set aside by the owner on 3 December
  2026 while the toggles were tried: `ROADMAP.md` has it.
- **Below the reference** (the keyboard open, a large font), the column scrolls and the button stays docked, as
  today.
- **Wider than a phone** (an unfolded foldable, a tablet, where Android 16 turns the app anyway and nothing is
  checked): the content at most 480dp wide, centered; the panel's color reaches both edges.

## Seen

On 3 December 2026, on a release in the emulator (API 37). The first display, digits with their placeholders: both
pages on the reference, on the AVD's own screen (411×842dp between the bars, keys at 80dp), at 200% (the column
scrolls, the button stays docked, with the keyboard open on Edit's name too), in both themes. The toggles: on the
reference, one day and two, a digit that leads to no date off. The owner tried the toggles on their phone, and asked
for the room for two and the digits held back; the result is not yet seen there.

## Ruled out

- **Leaving Material.** Single-purpose apps in Material (Google's Clock, Calculator, Phone) look neither empty nor
  cramped: the page's composition was the problem, not the design system.
- **An element added to fill the room**, such as a preview of the product's disc. At the reference there is no
  room for it, so it would have to vanish on small screens: what can vanish was not needed.
- **Decorating the background** (gradients, textures): not Material, and reads as filler.
- **The keypad's card stretched to the chips**, tried on the owner's phone: the gap moved inside the card.
- **The order in the app bar's overflow menu**: hidden. **As a control on the label's line**
  ("Expires on · DD/MM/YY ⇄"): the owner did not like it. **As a text button above the display**: a row the
  reference has no room for.
- **The name centered over the display**, and **the name as the app bar's title**: the owner kept it a label and
  a value; a title cannot be the name on the page that edits it.
- **The digits as the display, with the placeholders of the parts still missing** (`15 / MM / YY`), the days
  named in a line or in chips under it: the first implementation, tried on the owner's phone. Counted two digits a
  part, `34` showed `34 / MM / YY` over "3 Apr 2027"; cut as the day named reads them, `12`, which names the 12th
  or February 1, still showed one reading before the user picked. Digits that read two ways have no one cut.
- **Two digits a part** (`0304` for April 3), which makes every count of digits read one way: more taps for the
  dates typed most, which the owner ruled out.
- **A year of this century** (`2000 + YY`), the first rule: from 2100 on, no date with a year could have been
  typed.
- **Spelling the date out in Add products**: the toggles show the parts typed apart from those inferred, which a
  spelled date cannot.

## Rules that change

- The `views` skill's "the keypad, which types the date and nothing else": the keypad types the date's digits and
  picks the order they are read in.
- The `views` skill gains how a page uses the height beyond the reference: an element that grows to a maximum,
  then the room around a centered block; never a gap, and nothing that appears or vanishes with the height.
- `src/app/programs/expiration/program.ts`, `OrderPicked`: typed digits are cleared, no longer read in the new order;
  `DigitTyped`: a digit that leads to no date is rejected, where only a date's longest was.
- `src/libs/dates/digit-dates.ts`: a year is two digits, read in a window that slides with today; `MAX_DIGITS` is
  six.
- `src/libs/dates/digit-date-entry.ts`: `offered` gives each day with how the digits fall in its parts, and the day
  begun after the day named; `named` is the day named, first, no longer the only day offered.
- `edit-product.md`: the date's description ("The page", "The date"), and the clear key.

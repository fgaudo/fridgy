# Design: the date entry, redrawn

Decided with the owner on 3 December 2026, from mockups at 320×640dp, 384×777dp and 412×843dp between the system
bars, and implemented the same day; the date shown as toggles, and the digits on the panel, decided with the owner
the same day on the phone, after the first try (see "Ruled out"); the toggles spelled out, and digits alone read as
the part the order writes first, the same day. It changes the page that adds products and the page that edits a
product, which both draw the date's program, `src/app/programs/expiration/`: its view gives two pieces, the result
(with "Expires on") and the keypad (with the digits), which each page places. The page that adds products is laid
out on one screen since the same day ([`add-products.md`](add-products.md)), which made the date's sizes smaller
("On the reference" there). What [`edit-product.md`](edit-product.md) decides of the program, its states and its
rules stands, but for what this document changes.

## Why

On the owner's phone (a Galaxy S21, 384×777dp between the bars) both pages showed a gap of about 145dp between the
date's chips and the keypad. On the reference screen (`android-release` skill) the same column fits with about 10dp
to spare: the gap is exactly the height a common phone has beyond the reference. The column above the keypad was a
form of four small controls (the order's segmented button, an outlined field, the strip, the name), cramped on the
reference and adrift on a taller screen.

## The page

Both pages, read from the top:

1. **The app bar**, as today: 64dp, `surfaceContainer` once the column scrolls under it, the title "Add products" or "Edit product".
2. **The name's field**, at the top of the column.
3. **The cluster**, 16dp to 32dp under the name and 12dp over the panel.
4. **The panel**: the digits as typed, the keypad, and the page's dock under it ("Add" and "Scan", or "Save" and "Reset").

Every size is a Material one, the same on every screen: the reference fits it with no scroll, and a smaller screen
or a larger font scrolls. What a taller screen adds goes first between the name and the cluster, up to 16dp, and
the rest centers the two between the app bar and the panel. Decided with the owner on 3 December 2026, after the
rules that grew the keys and the room with the screen (see "Ruled out"); the centering and the gap the same evening,
on the owner's phone.

### The cluster

"Expires on" over the date, on the page's left margin.

- **The label** is `titleSmall` in `onSurface`: it heads the date's section. In `labelMedium` and
  `onSurfaceVariant` it read as a second supporting line under the name's, its twin in size and color (dropped
  by the owner on 3 December 2026). Not `primary`: tried and dropped by the owner.
- **The page that adds products** showed "Product" over the name here, on a second step of its own, and centered
  the block optically, 18dp lower, under the bar's title. On one screen the name is the field above, and the block
  sits under it.

### The date

What the digits mean, on one line across the page: the days proposed as toggles side by side, or what would be kept
when none is, as the chosen toggle alone.

- **Each day proposed is a toggle**, Material's medium outlined toggle button (56dp, `titleMedium`), half the line,
  in Material's connected button group: 2dp apart, the inner corners at 8dp (`shape.small`), the outer ones round,
  and the chosen toggle round all over. A lone day is a button alone, round. The group says "one of these", as
  the segmented button did, which Material 3 Expressive replaces with it; a segmented button wants two segments at
  least, and its checkmark takes room the reference does not have. The chosen toggle's corners move as it is chosen
  (`motion.md`, "The date entry"), decided with the owner on 3 December 2026. It is spelled out with the month's
  short name and the year in four digits, its parts in the order in use: `12 Dec 2026`, `Dec 12, 2026`,
  `2026 Dec 12`. The month's names are those the stored date shows, in the device's language. What was typed is in
  the darker tone, what the day adds in the lighter one, part by part, so that the toggle says what was typed and
  what was not:
  - **the day**, digit by digit: its digits typed, as typed (`03` shows `03`, `3` shows `3`), then the digit a day
    begun adds (`1`, then `0`). A day not typed is its number, `3`, all added;
  - **the month**, typed only when its digits were typed whole; inferred or begun, added;
  - **the year**: its century always added; of its last two digits, those typed in the typed tone, the rest added;
  - **the separators** were not typed, and are added.

  Spelled out, the toggle says which part is the day and which the month: numbers alone (`12 / 12 / 26`) did not.
  What it loses is which digit of a begun month was typed; the digits as typed stay on the panel. Decided with the
  owner on 3 December 2026.
- **Which days** (`DigitDateEntry.offered`, decided with the owner on 3 December 2026):
  - **one or two digits alone are the part the order writes first** of the day and the month, as a date is copied
    from a label, left to right (`DigitDates.datesOf`). In `DMY`, a day: the next such day on or after today (`1`,
    January 1, on December 3). In `MDY` and `YMD`, where with no year the month comes before the day, a month: its
    nearest day on or after today, today in this month, else the 1st of its next (`12` is today, December 3; `5` is
    May 1). Someone reading `12/03` on an American label types `12` and sees December, not the 12th;
  - **two where the digits read as a day and a month either way, neither with a year**: `12` (in `DMY`, the 12th
    or February 1; in `MDY`, December or January 2), `112` (February 11 or December 1). The nearer comes first and
    is chosen already, as the owner asked on 3 December 2026, so that a choice is always made: a tap picks the
    other. Before, neither was chosen until a tap, and "Add" waited;
  - **otherwise the nearest day the digits name, chosen already**, so that the fewest taps add it: `1212` is
    December 12, not February 1, 2012;
  - **then the nearest other day that more digits would name, cut another way** (`DigitDates.nearestBegun`): of the
    days `nearestCompletion` looks among, the nearest allowed but the one named, leaving out a day where the digits
    typed fall as in a reading they name already (the same digits, each part typed as long), which is that day with
    other parts inferred (`4`, the 4th, does not offer January 4), and a day whose year is begun, as a year is
    offered only typed whole. On December 3, 2026: in `DMY`, `1` offers January 1 and December 10 (`1▒`), `3`
    December 3 and 30, `10` December 10 and January 1 (`1/0▒`), `121` January 12 and December 12 (`12/1▒`); in
    `MDY`, `1` offers January 1 and today (month `1▒`), `120` January 20 and today (`12/0▒`), `51` May 1 and May 10;
    in `YMD`, `26` offers February 6 and today (`26`, the year typed whole). Nothing is added where no other day is
    (`4`, `1212`; `5` in `MDY`). The day named stays first and chosen, so the chosen toggle does not move and "Add"
    adds it; a tap picks the day begun;
  - **while they name none, the nearest day ahead that more digits would**, chosen
    (`DigitDates.nearestCompletion`): `344` shows `3 Apr 2040`, its year begun, and "Add" adds April 3, 2040;
    `12124` shows `12 Dec 2040`.
  - **No reading has to be offered for its day to be reachable.** Six digits (`DDMMYY`) always read one way, so
    every day allowed can be typed whole; the shorter forms are shortcuts. In 2099, `1201` shows January 12, 2100,
    and February 1, 2101 is typed `010201`.
- **A year is typed in two digits**, and only so: a date is six digits at most (`DDMMYY`). The two digits name the
  year that ends in them from 50 years before today's year to 49 after it: in 2026, `27` is 2027, `12` is 2012 and
  `76` is 1976; in 2099, `01` is 2101. The window slides with today, so a year can always be typed. A past year is
  ruled out by the days the page allows, not by the window: the page that edits a product still takes one, to
  correct a typo. Decided with the owner on 3 December 2026. Shown, a year has its four digits, on the toggles as in
  the stored date spelled out in Edit.
- **The tones**, measured on both schemes (asked by the owner on 3 December 2026, as the typed and the added digits
  were hard to tell apart, and the chosen toggle from the others):
  - **the weight** tells them apart too, in every state: typed in `labelLarge`'s emphasized weight (700), added in
    its own (500). It is the same whether the toggle is chosen or not, so that the text keeps its width when it is;
  - **a toggle not chosen** is outlined (`outlineVariant`) on the surface: typed in `onSurface`, added in
    `onSurfaceVariant`, Material's role for secondary text, which the spec keeps at 4.5:1 or more on any surface
    whatever the palette (6.3:1 here in the light scheme, 8.4:1 in the dark). The two tones are 2.0:1 and 1.8:1 apart,
    which alone did not tell them apart: the weight does. Until 3 December 2026 the added tone was `outline`, 3.0:1
    and 3.6:1 from the typed one but 4.2:1 on the surface, under the 4.5:1 text needs: the spec promises it only 3:1;
  - **the chosen toggle** is Material's selected filled toggle: `primary`, the color of "Add", which commits it,
    6.3:1 on the light surface and 9.8:1 on the dark. Both tones are `onPrimary` (6.1:1), and the weight alone tells
    them apart: no role on `primary` reads at 4.5:1 and stands apart from `onPrimary` (`surfaceContainerHighest`, the
    closest, is 5.0:1 on it but 1.2:1 from `onPrimary`). It was first filled with `surfaceContainerHighest`, hardly
    seen in the dark scheme, then with `primaryFixed`, until 3 December 2026: its added digits read at 3.5:1, and
    on the light surface its fill was 2.1:1, under the 3:1 a state needs;
  - **while the date is locked**, both tones are `disabledContent`, and the chosen toggle is filled with
    `disabledContainer`, as Material draws a disabled control.
- **The chosen toggle stays enabled**, as Material's selected segment does: a tap on it shows its ripple and changes
  nothing. It is disabled only while the date is locked. Disabled at the release that chose it, it cut its ripple
  short as it filled.
- **No digits read "No expiration"**, on both pages: the product is added, or saved, never expiring, as the
  untouched date of a product that never had one shows. It is drawn as the chosen toggle alone, not pressed, since
  there is nothing to choose: it is what "Add" or "Save" keeps, as a chosen day is, and the line keeps its look
  when the first digit turns it into a day. Large (32sp, `headlineLarge`), it read as a title, too loud for a value;
  changed by the owner on 3 December 2026. The order is shown by its key, and how to type a date by the
  hint over the keys. The order's placeholders, `DD / MM / YY`, dimmer, stay while digits name no day yet.
- **No day possible**: "Not an upcoming date", in the error's color. Typing cannot reach it (see "The digits");
  the time passing can.
- **One line, always 56dp**: the toggles, the placeholders and the error are as tall, so nothing moves as a second
  day comes or goes. One day takes the first half, and so does "No expiration"; the placeholders, large, or the error
  take the whole line. At a
  large font the line grows, and the column scrolls.
- **A toggle is 56dp tall**, Material's medium button, with a small one's 16dp sides: medium's 24dp wrapped
  `Jan 25, 2027` onto two lines on the reference, beside a toggle on one. Chosen by the owner over the small button
  (40dp, `labelLarge`) on 3 December 2026, on the phone: its text reads better. The 16dp it adds came from the dock,
  now Material's bottom app bar's 12dp over and under the buttons, and from the cluster's 16dp over the panel, now
  12dp (`add-products.md`, "On the reference").
- **Edit product, the stored date untouched** (`Kept`): the date spelled out, "3 Feb 2027", or "No expiration", as
  the chosen toggle alone, not pressed; the digits' line says "Type a new date to change it". The first key starts a new
  date: a digit begins it, and the backspace, pressed or held, removes the stored date, whose digits were never seen.
- **Text, not a control**, but for the toggles: the date keeps its colors while it takes no key, so nothing
  flashes for the frame or two of a save. While the page that adds products waits, the date is held: every control
  keeps the look it will have, the toggles and the keys too (`add-products.md`, "The program").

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
  Its padding is 16dp, Material's margin of a compact window, as the page's sides.
- **The keys are Material's medium buttons**, 56dp, on every screen.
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
  - **Each key follows its own finger, and takes its press as the finger lands**, as a phone's dialer does
    (decided with the owner on 3 December 2026). Typed fast with two fingers, the second lands before the first has
    lifted, though the user does not notice. React Native's `Pressable` follows one touch at a time: the second
    finger was given to the first key's gesture, and its own key was never asked. On release, both keys were lost;
    on touch, the second. Gesture Handler's `Touchable`, a native button, follows its own finger, once it is not
    `exclusive`. On the emulator, with touches injected through its console, `4` then `5` with the second finger
    down before the first lifted typed `4` alone with React Native's, and `45` with Gesture Handler's. A screen
    reader's double tap is the keys' `activate` action. The days to pick still act on release, and are exclusive:
    they are not typed in a run.
- **The button** is docked under the keypad, on the panel's color, as today. With the keyboard open (Edit's name),
  the column scrolls under it, the panel's color continuing.

### On other screens

- **The reference** (320×640dp) fits with no scroll (`add-products.md`, "On the reference").
- **Taller than the reference**: the same sizes; the first 16dp between the name and the cluster, the rest above
  the name and under the cluster alike. On the owner's phone, about 133dp.
- **Below the reference** (the keyboard open, a large font), the column scrolls and the button stays docked, as
  today.
- **Wider than a phone** (an unfolded foldable, a tablet, where Android 16 turns the app anyway and nothing is
  checked): the content at most 480dp wide, centered; the panel's color reaches both edges.

## Seen

On 3 December 2026, on a release in the emulator (API 37). The first display, digits with their placeholders: both
pages on the reference, on the AVD's own screen (411×842dp between the bars, keys at 80dp), at 200% (the column
scrolls, the button stays docked, with the keyboard open on Edit's name too), in both themes. The toggles: on the
reference, one day and two, a digit that leads to no date off. The owner tried the toggles on their phone, and asked
for the room for two and the digits held back; the result is not yet seen there. The toggles spelled out, the same
day: on the reference, in the light theme, `1`, `12`, `120` and `121` in `DMY` and in `MDY`, nothing cut, each piece
in its tone (`Dec 03, 2026`: `Dec 0` typed, `3, 2026` added); `120` in `MDY` at 200% fits, its text made smaller.
Not yet seen on the owner's phone. The sizes of `add-products.md`, the same day, on a debug build in the emulator
(API 37): both pages on the reference with no scroll, one day and two, both themes, and at 200%, where the column
scrolls with its keys whole. The cluster 12dp clear of the panel, the same day, on a debug build in the emulator
(API 37): both pages on the AVD's own screen the same, pixel for pixel, as before; on the reference the panel where it
was and the cluster 12dp above it; at 200%, nothing overlaps. The Material sizes, the same day, on a release: in
the emulator (API 37) both pages on the reference with no scroll, no digits, one day and two side by side
(`Jan 25, 2027` fits its half), and Add at 200%, where the column scrolls with its keys whole; on the owner's phone,
the name and the date right over the panel.

The toggles at Material's medium size, the cluster centered with its gap, and the dock at 12dp, the same evening, on
the dev build (`README.md`, "Develop on a device"): in the emulator (API 37), Add on the reference with no scroll,
two days side by side each on one line, and at 200%, where the column scrolls with its keys whole and both days wrap
alike; on the owner's phone, Edit centered with the gap at
32dp, and the medium toggles, which the owner chose there.

## Ruled out

- **Leaving Material.** Single-purpose apps in Material (Google's Clock, Calculator, Phone) look neither empty nor
  cramped: the page's composition was the problem, not the design system.
- **A layout for each size of screen**, as media queries choose one: every phone upright is the same window class of
  Material's, a smaller layout would have to fit the same column in 640dp, and the view would need the window's size
  in its model. The flex rules already give each height its layout.
- **Sizes that grow with the screen**, the first implementation: keys from 48dp on the reference to 80dp, two thirds
  of a taller screen to the panel and one third to the date's room, spacers that put the room's share first under
  the name. To fit the reference, the keys, the toggles (44dp) and the paddings (12dp) were made smaller than
  Material's, and the growth took nested flex rules that Yoga measured inconsistently. Dropped by the owner on
  3 December 2026: the sizes are Material's, and what does not fit the reference is rethought, not shrunk.
- **The cluster centered between the name and the panel**, the first step after: on a taller screen it floated
  apart from both. The name and the cluster are centered together instead, as one block.
- **The name and the cluster sitting on the panel**, the step after that: a taller screen left its whole height
  under the app bar. Replaced by the owner on 3 December 2026.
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
- **The toggles as numbers** (`12 / 12 / 26`, every part two digits), their first form: numbers alone do not say which
  part is the day. Spelled out, the toggles still show part by part what was typed (see "The date").
- **Digits alone as a day in every order**, the first rule: in `MDY`, `12`, copied from `12/03`, showed December 12,
  only the day lit.
- **Offering a day begun only in the same cut**, its last part of one digit made two, the first rule: `10` offered
  nothing, and `1` in `MDY` the 10th to the 19th, which a month alone no longer names.

## Rules that change

- The `views` skill's "the keypad, which types the date and nothing else": the keypad types the date's digits and
  picks the order they are read in.
- The `views` skill gains how a page uses the height beyond the reference: Material's sizes on every screen, and
  what is left around the page's content; nothing that appears or vanishes with the height.
- `src/app/programs/expiration/program.ts`, `OrderPicked`: typed digits are cleared, no longer read in the new order;
  `DigitTyped`: a digit that leads to no date is rejected, where only a date's longest was.
- `src/libs/dates/digit-dates.ts`: a year is two digits, read in a window that slides with today; `MAX_DIGITS` is
  six. Digits alone are a day in `DMY` and a month in `MDY` and `YMD`; `nearestBegun` looks among every cut that more
  digits would name.
- `src/libs/dates/digit-date-entry.ts`: `offered` gives each day with how the digits fall in its parts, and the day
  begun after the day named; `named` is the day named, first, no longer the only day offered.
- `src/app/programs/expiration/`: the model gives each part of a day offered as the view draws it spelled out (the
  day's digits, the month's tone, the year's century and digits), and the order its separators follow.
- `edit-product.md`: the date's description ("The page", "The date"), and the clear key.

# Design: the date entry, redrawn

Decided with the owner on 3 December 2026, from mockups at 320×640dp, 384×777dp and 412×843dp between the system
bars, and implemented the same day. It changes the second step of `add-products` and the page that edits a
product, which both draw the date's program, `src/app/programs/expiration/`: its view gives three pieces, the
display (with "Expires on"), the line under it and the keypad, which each page places. What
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
4. **The panel**: the keypad, and the page's filled button ("Add", "Save") under it.

### The cluster

Pairs of a label and a value, aligned on their left edge, the whole block centered across the page:

- **Add products**: "Product" over the name, then 16dp, then "Expires on" over the display. The name is
  `headlineSmall` (24/32), on one line, cut with an ellipsis past the page's width.
- **Edit product**: "Expires on" over the display. The name is the field above.
- **The labels** are `labelMedium` in `onSurfaceVariant`, both alike. Not `primary`: tried and dropped by the owner.
  A value starts right under its label: the display's line height is tight (44 for 40sp), so that its digits sit
  as close under "Expires on" as the name under "Product".
- **Under the display**, centered, what the digits mean:
  - the hint of how to type a date, while the digits name no day yet;
  - **one day: a line of text** that spells it ("15 Dec 2026"), the day the button will add;
  - **several days: the chips**, to pick one, as today;
  - no day possible: "Not an upcoming date", in the error's color.
- **Optical centering.** The block is centered between the bottom of the title's text and the panel's top, not
  between the bar's edge and the panel: the bar holds 18dp under its title's line (64dp, a 28dp line centered).
  The room's bottom padding is 18dp more than its top.

### The display

The digits as typed, one line: what was typed in `onSurface`, the parts still missing as their placeholders in a
dimmer tone (`outline`: `15 / MM / YY`), in the order in use. The placeholders tell the order: no other control on
the page does.

- **The digits are never grouped.** A part is missing while its first digit, at two digits a part, is not typed:
  `1` shows `1 / MM / YY`, `151` shows `151 / YY`. A day or a month may be one digit, so slashes put between the
  digits would read them one way (`15/1`), and a part begun is not shown missing. Past six digits nothing is.
- **Text, not a control.** The display and the line keep their colors while the page's form is locked (a product
  added, saved): only what takes a press is drawn disabled, so nothing flashes for the frame or two of an add.

- **A fixed size, 40sp**, scaled by the user's font size, shrunk only to fit the line (React Native's
  `adjustsFontSizeToFit`, one line), as a calculator's display does. Never grown to fill the width: a size that
  followed the width would change while typing (`15/MM/YY` becomes `15/12/2026`, two characters longer), and
  would ignore the user's font size.
- **Edit product, the stored date untouched** (`Kept`): the date spelled out, "3 Feb 2027", or "No expiration";
  under it the line "Type a new date to change it", no chips. Digits on their own read two ways (`03/02/2027`).
  The first key turns the display into digits, as on the page that adds products: a digit starts a new date, and
  the backspace, pressed or held, removes the date, whose digits were never seen.
- **Add products never spells out the digits typed.** A day and a month may be one digit, and the year is
  optional: `15` is the 15th or the 1st of May, `1512` still takes a year. And the display shows what the keys
  typed: a backspace must erase a digit that is seen. The spelled day is the line or the chip under the display.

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
    the key, and the display shows the same placeholders, which grow. A press reads the digits in the next order, `DMY`, `MDY`, `YMD` and round,
    and keeps it, as the segmented button did. It replaces the segmented button: the order is chosen once (its
    default is the device's locale, `src/infrastructure/storage/date-order.ts`), and the button took a row of every
    date entry.
  - **A change of order clears the digits typed.** Read in another order, digits may name another valid day, which
    the user would not notice. The stored date untouched stays: it is spelled out, so the order does not change
    what is seen.
  - **The backspace** erases the last digit; held, it clears them all. The clear key is gone: the order's key took
    its place.
- **The line under the display** is as tall as a chip (32dp), whatever it shows: the cluster, centered, does not
  move as the chips come and go.
- **The button** is docked under the keypad, on the panel's color, as today. With the keyboard open (Edit's name),
  the column scrolls under it, the panel's color continuing.

### On other screens

- **The reference** (320×640dp) fits with about 6dp to spare, keys at 56dp: one row fewer than today (the
  segmented button), a display taller than the field it replaces.
- **Below the reference** (the keyboard open, a large font), the column scrolls and the button stays docked, as
  today.
- **Wider than a phone** (an unfolded foldable, a tablet, where Android 16 turns the app anyway and nothing is
  checked): the content at most 480dp wide, centered; the panel's color reaches both edges.

## Seen

On 3 December 2026, on a release in the emulator (API 37): both pages on the reference (keys at 57dp, nothing
scrolls), on the AVD's own screen (411×842dp between the bars, keys at 80dp), at 200% (the column scrolls, the
button stays docked, with the keyboard open on Edit's name too), in both themes, a change of theme keeping the
page. Not yet on the owner's phone: `ROADMAP.md` has the step.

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
- **Spelling the date out in Add products once the month is typed**: see "The display".

## Rules that change

- The `views` skill's "the keypad, which types the date and nothing else": the keypad types the date's digits and
  picks the order they are read in.
- The `views` skill gains how a page uses the height beyond the reference: an element that grows to a maximum,
  then the room around a centered block; never a gap, and nothing that appears or vanishes with the height.
- `src/app/programs/expiration/program.ts`, `OrderPicked`: typed digits are cleared, no longer read in the new order.
- `edit-product.md`: the date's description ("The page", "The date"), and the clear key.

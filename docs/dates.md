# Design: days and the device's zone

## Decisions

- **An expiration is a day of the calendar, not an instant.** A package prints a day, and the user means that day
  wherever the phone is. `libs/dates/day.ts` holds it as `YYYY-MM-DD`, and `product.expiration_date` stores that text,
  which orders as the days do.
- **The creation date is an instant**, in UTC (ISO 8601): when the product entered the fridge. It falls on a day of the
  calendar in every zone (`Day.isOnCalendarInEveryZone`): a day or more away from both ends of the years 0 to 9999,
  since no zone is a whole day away from UTC. `Product.make` and `Product.fromSnapshot` both ask it. A stored row that
  breaks it is listed as data that is no product, and can be deleted. On the phone, Hermes reads a day before 1582 in
  the Julian calendar, two days later at year 0 (26 December 2026): still in those years.
- **"Today" is the device's day.** The clocks (`libs/timers`, `every`) send the time as a `DateTime.Zoned`, in the
  `DateTime.CurrentTimeZone`. `update` reads the day and the zone from that value, never from `Date` or `Intl`.
- **A clock reads the time every second, and sends it every 30.** React Native's timers wait on `System.nanoTime()`
  (`JavaTimerManager.kt`), which stands still while the phone is in deep sleep (Android's `SystemClock`, read on 25
  December 2026): one sleep of 30 seconds, begun in the evening, would have as much left in the morning, and a product
  added meanwhile would take the day before. So a phone that wakes, or whose clock is put back, is right within a
  second, and nothing is drawn more often.
- **The entrypoint provides the zone**, with `DateTime.layerCurrentZoneLocal`, read once, when the app starts. The tests
  provide their own.
- **The keypad's rules take today as a day.** `libs/dates` knows nothing of zones: the date's program gives them today
  in the zone, both of which it reads of its page (`Expiration.todayOf`). Given no instant, the date changes only as the
  day does, not at each tick.
- **A product has expired from the start of the day after its expiration day, in the device's zone**
  (`Product.expirationStatus`, `Product.freshness`). The day counts ("in 3 days") are differences between days, so a day
  of 23 or 25 hours never counts wrong. A product is getting old by the days from its creation's day in that zone
  (`docs/freshness.md`): every status changes at midnight only.
- **A new product may expire from its creation's day in the device's zone** (`Product.canExpireOn`).
- **A stored product is read whatever its expiration day** (`Product.fromSnapshot`): the zone it was created in is not
  stored. A product set to expire the day it was added, in New York, has an expiration before its creation's day once
  the phone is in Tokyo.
- **An edit allows the day the product expires on already, and every later day**, as well as the days a new product
  created at the same time could expire on (`Product.canBeEditedToExpireOn`, `Product.edit`). Without it, the product
  above could not even be renamed in Tokyo.
- **The views write a day without a zone shift** (`Day.format`): the day shown is the day typed, in English.

## Not done

A phone that changes zone while the app runs keeps the old zone's days until the app restarts. Reading the zone at each
tick would need a service of the platform in place of `CurrentTimeZone`.

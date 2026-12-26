import * as DateTime from 'effect/DateTime'
import * as fc from 'fast-check'

/** Any instant from 1970 to 2100. */
export const utc = fc.integer({ min: 0, max: 4_102_444_800_000 }).map((millis) => DateTime.makeUnsafe(millis))

const DAY = 86_400_000
// The first instant of the years 0 to 9999, and the first after them.
const ENDS = ['0000-01-01T00:00:00.000Z', '+010000-01-01T00:00:00.000Z'].map((text) =>
  DateTime.toEpochMillis(DateTime.makeUnsafe(text))
)

/** Any instant a `DateTime` holds, often within two days of an end of the years 0 to 9999. */
export const anyUtc = fc.oneof(
  utc,
  fc.integer({ min: -8_640_000_000_000_000, max: 8_640_000_000_000_000 }).map((millis) => DateTime.makeUnsafe(millis)),
  fc.tuple(fc.constantFrom(...ENDS), fc.integer({ min: -2 * DAY, max: 2 * DAY })).map(([end, millis]) =>
    DateTime.makeUnsafe(end + millis)
  ),
)

/**
 * A zone of the device: UTC, the farthest from it either way, offsets of half and three quarters of an hour, and
 * zones whose clocks change, one of them at midnight. The farthest east is not `Pacific/Kiritimati`, which had no
 * 31 December 1994: a day that a zone skips has no instant to test at.
 */
export const zone = fc.constantFrom(
  'UTC',
  'Pacific/Pago_Pago',
  'America/New_York',
  'America/Santiago',
  'Europe/Rome',
  'Asia/Kolkata',
  'Asia/Tokyo',
  'Pacific/Chatham',
  'Etc/GMT-14',
).map((name) => DateTime.zoneMakeNamedUnsafe(name))

/** Any instant from 1970 to 2100, in a zone of the device. */
export const zoned = fc.tuple(utc, zone).map(([date, zone]) => DateTime.setZone(date, zone))

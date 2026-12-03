import * as Channel from 'effect/Channel'
import * as Context from 'effect/Context'
import type * as Duration from 'effect/Duration'
import * as Effect from 'effect/Effect'
import type * as Source from '#libs/source/source.ts'

/**
 * How long a press is held before it is a long press: the system's setting, which the user may change while the app
 * runs. Told at once when observed, then at each change.
 */
export class LongPress extends Context.Service<
  LongPress,
  {
    readonly delays: Source.Source<Duration.Duration, never>
  }
>()('b8672d6e9887ec55') {}

/** A program's subscription to the delay: a message for each. */
export const delaysAs = <Message>(
  toMessage: (delay: Duration.Duration) => Message,
): Source.Source<Message, never, never, LongPress> =>
  Channel.unwrap(Effect.map(Effect.service(LongPress), ({ delays }) => Channel.map(delays, toMessage)))

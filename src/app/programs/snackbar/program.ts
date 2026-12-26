// Material's snackbar: one at a time, each for a few seconds from when it was told. It is none, or one standing
// (`maybeStanding`), whose time is counted once the clock has said when it was told. It knows nothing of what it
// tells: its parent names the notices, draws the one standing, and reads it as the output.
import * as Tea from '@fgaudo/effect-tea'
import * as Channel from 'effect/Channel'
import * as Data from 'effect/Data'
import * as DateTime from 'effect/DateTime'
import * as Duration from 'effect/Duration'
import * as Effect from 'effect/Effect'
import * as Match from 'effect/Match'
import * as Opt from 'effect/Option'
import { TimeToAct } from '#infrastructure/time-to-act/time-to-act.ts'
import { snackbarDuration } from '#libs/material-motion/durations.ts'

/** Material shows one snackbar at a time: one that comes after another waits for it to leave. */
export type Entrance = 'Alone' | 'AfterAnother'

/**
 * How long a snackbar stands: `Long` for one with an action, to read it and reach for the action. `Long` lasts as
 * long as the user's time to take action, when that is longer.
 */
export type Lasting = 'Short' | 'Long'

const DURATIONS: Readonly<Record<Lasting, Duration.Duration>> = {
  Short: Duration.millis(snackbarDuration.short),
  Long: Duration.millis(snackbarDuration.long),
}

/** The time a snackbar has: it leaves at `until`, and at most `atMost` after its timer starts, wherever the clock is. */
export type Time = Readonly<{ until: DateTime.Utc; atMost: Duration.Duration }>

export type Standing<Notice> = Readonly<{
  /** Tells one snackbar from the next: never used again. */
  id: number
  notice: Notice
  entrance: Entrance
  /** `None` until the clock has said when it was told. */
  maybeTime: Opt.Option<Time>
}>

export type State<Notice> = Readonly<{
  /** How many notices were told so far: the id of the next. */
  told: number
  maybeStanding: Opt.Option<Standing<Notice>>
}>

/** What its parent tells it. */
export type External<Notice> = Data.TaggedEnum<{
  /** A notice to show: it takes the place of the one standing. */
  Told: { notice: Notice; lasting: Lasting }
  /** The notice standing was acted upon: it leaves at once, and raises no event. */
  Dismissed: object
}>

export type Message = Data.TaggedEnum<{
  // From commands.
  Stamped: { id: number; time: Time }
  // From subscriptions.
  /** The snackbar has stood its time. */
  Expired: { id: number }
}>

const Message = Data.taggedEnum<Message>()

export type Command = Data.TaggedEnum<{
  /** Reads when the snackbar was told, which says when it leaves. */
  Stamp: { id: number; lasting: Lasting }
}>

const Command = Data.taggedEnum<Command>()

export type Event<Notice> = Data.TaggedEnum<{
  /** A notice has stood its time, and left. One replaced or dismissed raises none. */
  Expired: { notice: Notice }
}>

/** The snackbar's timer: it starts anew with each snackbar, and as its page is back from under another. */
export type Key = Data.TaggedEnum<{ Standing: { id: number; time: Time } }>

const Key = Data.taggedEnum<Key>()

/** The notice standing. A message that acts on it names it by its `id`: another may stand by the time it arrives. */
export type Output<Notice> = Opt.Option<Readonly<{ id: number; notice: Notice }>>

/** The snackbar to draw. `id` tells one from the next, to draw each anew. */
export type Model<Notice> = Opt.Option<Readonly<{ id: number; notice: Notice; entrance: Entrance }>>

const stamp = Effect.fn('StampSnackbar')(function*({ id, lasting }: Readonly<{ id: number; lasting: Lasting }>) {
  const now = yield* DateTime.now
  const { forControls } = yield* TimeToAct
  const stands = lasting === 'Long' ? yield* forControls(DURATIONS.Long) : DURATIONS.Short
  return Opt.some(Message.Stamped({ id, time: { until: DateTime.addDuration(now, stands), atMost: stands } }))
})

// A snackbar stands from when it was told, not from when its page is shown: hidden under another page past its
// end, it leaves as soon as the page is back. The clock may have been put back meanwhile, which puts `until` far off:
// it then stands its whole time again, and no longer.
const stand = Effect.fn('StandSnackbar')(function*({ id, time }: Readonly<{ id: number; time: Time }>) {
  const now = yield* DateTime.now
  const left = Duration.millis(Math.max(0, DateTime.toEpochMillis(time.until) - DateTime.toEpochMillis(now)))
  yield* Effect.sleep(Duration.min(left, time.atMost))
  return Message.Expired({ id })
})

type Step<Notice> = Tea.Transition<State<Notice>, Command, Event<Notice>>

/** The snackbar of the notices a parent names: `make<Notice>()`, declared as a child that is always there. */
export const make = <Notice>() =>
  Tea.program<{
    state: State<Notice>
    model: Model<Notice>
    message: Message
    command: Command
    event: Event<Notice>
    external: External<Notice>
    output: Output<Notice>
    key: Key
  }>().make({
    init: { state: { told: 0, maybeStanding: Opt.none() } },

    external: (message) => (state) =>
      Match.valueTags(message, {
        Told: ({ notice, lasting }): Tea.Step<State<Notice>, Command> => ({
          state: {
            told: state.told + 1,
            maybeStanding: Opt.some({
              id: state.told,
              notice,
              entrance: Opt.isSome(state.maybeStanding) ? 'AfterAnother' : 'Alone',
              maybeTime: Opt.none(),
            }),
          },
          commands: [Command.Stamp({ id: state.told, lasting })],
        }),
        Dismissed: (): Tea.Step<State<Notice>, Command> => ({
          state: Opt.isSome(state.maybeStanding) ? { ...state, maybeStanding: Opt.none() } : state,
        }),
      }),

    update: (message) => (state) =>
      Match.valueTags(message, {
        // A command cannot be cancelled: the stamp of a snackbar replaced or dismissed since arrives late.
        Stamped: ({ id, time }): Step<Notice> =>
          Opt.match(state.maybeStanding, {
            onNone: () => Tea.reject,
            onSome: (standing) =>
              standing.id === id
                ? { state: { ...state, maybeStanding: Opt.some({ ...standing, maybeTime: Opt.some(time) }) } }
                : Tea.reject,
          }),
        Expired: ({ id }): Step<Notice> =>
          Opt.match(state.maybeStanding, {
            onNone: () => Tea.defect('Expired while no snackbar stands: its timer runs only while one does'),
            onSome: ({ id: standing, notice }) =>
              standing === id
                ? { state: { ...state, maybeStanding: Opt.none() }, events: [{ _tag: 'Expired', notice }] }
                : Tea.defect('Expired for a snackbar that no longer stands: its timer is keyed by its id'),
          }),
      }),

    runCommand: Match.typeTags<Command>()({ Stamp: stamp }),

    subscriptions: (state) =>
      Opt.match(
        Opt.flatMap(state.maybeStanding, ({ id, maybeTime }) => Opt.map(maybeTime, (time) => ({ id, time }))),
        {
          onNone: () => [],
          onSome: (timed) => [Key.Standing(timed)],
        },
      ),

    listen: (key): Tea.Subscription<Message> => Channel.fromEffectDone(stand(key)),

    output: (state) => Opt.map(state.maybeStanding, ({ id, notice }) => ({ id, notice })),

    makeModel: (state) => Opt.map(state.maybeStanding, ({ id, notice, entrance }) => ({ id, notice, entrance })),
  })

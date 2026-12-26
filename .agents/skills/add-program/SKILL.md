---
name: add-program
description: How to add a program to Fridgy's tree of Elm-style programs in src/app (a page of the root, or a child of a page), with its view and property tests, and how a parent declares it. Use when creating a page, splitting a program into children, or changing how a parent declares, starts or draws a child.
---

# Add a program

Read the runtime's guide first: `node_modules/@fgaudo/effect-tea/skills/effect-tea/SKILL.md` says which of its pages to
read for what. This skill holds only what the app adds to it. The programs to copy are `src/app/children/about` (a page
in one module) and `src/app/children/home` (a page split by concern, with a child).

## The folder

Every program is a folder of the same shape, at any depth:

```
<program>/
├─ program.ts               State, Message, Event, Command, ViewModel, program
├─ <concern>.ts             once the program is split: a concern's messages, update and view model
├─ view.tsx                 the view (the `views` skill); none where the parent draws it (the snackbar)
├─ <part>.tsx               once the view is split: a part of it (Home's `rows.tsx`), under the view's rules
├─ program.test.ts          property tests of update, the view and the subscriptions
├─ program.test_arbitrary.ts  generators of its states and messages, valid values only
└─ children/<child>/        its own children, of this same shape
```

The root alone also has `programs/<program>/` ("A program two programs use").

A program splits only when it is too large (300–400 lines), as the guide's "Splitting a program" says. Parts that read
each other's state are one program, and the size yields to that. In `add-products` the name, its lookup, the scanner and
the submission read one another and stay one program, however long; the date (`programs/expiration`, whose `output` the
submission makes a product of) and the fridge (`children/fridge`, told each product added) are children.

### Splitting

The examples are `add-products` (`name.ts`, with the lookup that replaces the name; `scanner.ts`; `submission.ts`) and
`home` (`list.ts`, `selection.ts`, `clock.ts`, `status.ts`).

- `program.ts` keeps the types the program is made from, its declaration, and an `update` whose `switch` gives each
  message to the one concern that owns it. A parent declares its children apart from `withChildren`
  (`const children = { … }`) and exports what the concerns take and tell, read from them, never written by hand:
  `type Outputs = Tea.OutputsOf<typeof children>`, `type Tell = Tea.TellOf<typeof children>`.
- A concern's module holds its messages, its state's types, the effects of its commands, its subscriptions with the keys
  that list them, its `update` and its parts of the view model. It makes the program's commands and events with
  `Data.taggedEnum<Command>()`. A concern too small to pay for a module stays in `program.ts` (closing, the menu).
- A concern imports `program.ts` with `import type` alone, and the concerns import each other's values one way only: a
  cycle of values leaves a module's exports undefined while the other loads. Two concerns that would write each other
  are one. One that only reads another's field reads it from the state.
- The modules are private to the folder. The view, the tests and the arbitraries import each type from the module that
  declares it.

## `program.ts`

- `State` is one explicit state machine per concern: a union with a case per state, no shared flags, no derived data.
  What depends on time is computed in `makeViewModel` from a `now` that a clock subscription keeps in the state.
- The program names its types, then is made: `const { make } = Tea.program<{ state: State; viewModel: ViewModel;
  message: Own; command: Command; event: Event; key: Key }>()`, then `export const program = make({ … })`, or
  `withChildren({ … }).make({ … })`. `message` names its own messages only, and the program exports all of them as
  `type Message = Tea.MessageOf<typeof program>`.
- Messages are a `Data.TaggedEnum`. `Message`, `Event` and `Command` are exported as types only: tests build their own
  constructors.
- `update` returns `Tea.reject` for a message that does not apply but may still arrive, and throws `Tea.defect(reason)`
  for one the state and the run rule out (the guide, "Rejections and defects"). A message of the view, or an event
  raised for one, is never a defect.
- `ViewModel` is picked from the state, as `update` reads it, never by calling `update`. It has a case for each state
  drawn with other elements (`Loading`, `Form`), and is one record where the states differ only in what the controls
  take (`AddProducts`). A button is a `Control<Message>`, or its message where it always takes (the `views` skill, "The
  view model decides, the view draws"). It holds no function: a message for each value of a small set is held for each
  value (a keypad's digits).
- What an element gives (a field's text, a layout's height) is a message the view model holds without its value
  (`typed: { _tag: 'NameTyped' }`), and the view fills. `update` never rejects it by its value: one that changes nothing
  keeps the very same state. A state made from an element's events follows what each tells whole, never a phase rebuilt
  from a start and an end that come apart: one lost or late leaves it wrong. Where both are needed, they are one
  gesture's.
- Commands turn expected failures into messages with `Effect.match({ onSuccess, onFailure })` then `Effect.asSome`, as
  the last steps of their `Effect.fn`, and carry `Effect.withLogSpan`.
- What a page loads is a subscription, its key listed while the state waits (`About`'s licenses, the scanner's
  `camera-check`): it stops as the page is left. A save is a command. A subscription maps a service's `Source<A, never>`
  into messages (`Channel.unwrap`, `Channel.map`); a process that ends turns its `Done` into one.
- **The back button is the root's**, and no other program subscribes to it. The platform asks at each press whether it
  is the app's, and only the current state can answer, so it is no subscription. The root's view model gives `back`, the
  message a press sends, while a page is over Home or Home's `output` says that it has something to close (`takesBack`);
  with none, the platform leaves the app. A press that comes when nothing takes it, sent from a view model the state has
  moved past, is rejected. The entrypoint binds the button to it (`src/infrastructure/back-button`), and a test sends it
  (`user.test_support.ts`).
  - The root tells each press to the page shown, as the external message `BackPressed`. A page over Home answers it in
    every state: it closes what it has open, asks to be left, or holds the press during a write.
  - The page says in its `output` whether a press leaves it (`backLeaves`), by the predicate `external` answers by, and
    its test holds the two together. Android's back gesture previews by it (`docs/motion.md`, "Android's predictive
    back", decision 6).
  - A child that held what a press closes would say so in its own `output`, for its parent to pass the press on.

## Declaring a child

The guide's "Composition" and "Events and external messages" say how: `child`, `childWhen` and `childById`, the `flags`
a child starts from, the `key` that says who it is, the `input` it reads, `listening`, its events, its `output` and what
it is told. `add-products` is the example of a child that reads its page's state:

```ts
export const program = withChildren({
  Fridge: Tea.child(Fridge.program), // always there
  Expiration: Tea.child(Expiration.program, {
    flags: () => newDate, // what it starts from
    key: () => 'visit', // who it is: another key would start it again
    input: (state) => ({ maybeToday: …, lock: … }), // what it reads of the parent's state, as it is now
  }),
}).make({ … })
```

- Whether a child is there is said by its declaration, never by rejecting its messages.
- The `key` of a child with flags is what makes it another: the page shown, for the root's `EditProduct`; the product's
  id, for its date; a constant, for one that never starts again (`add-products`' date).
- Where the parent's state says that a child is there, make the view model from the child's `Option`, as the root does
  of its pages, so that no state needs a defect. Where the state decides the view model first, the `None` no state
  reaches is a `Tea.defect`.
- A child that comes and goes while its parent stays is drawn by its instance: the view model holds the number beside
  the child's view model, and the view gives it to the dispatch
  (`Tea.forwardTo(dispatch, { _tag: '<Child>', instance })`) and to the key. A tap of a frame drawn for an instance that
  is gone is then rejected.
- A parent reads what holds in a child through its `output`, never a copy of it. Two siblings talk through the parent;
  one that grows logic there is a sign that they are one child.
- The view hands each child's view the dispatch of `Tea.forwardTo` and the child's view model whole, and never reads its
  fields, except those of a child without a view (the snackbar). The child's view is declared through `memoized` (the
  `views` skill), and the parent's `program.test.ts` checks it with `viewsDrawnAgain`.

## What it needs from outside

A program lists the infrastructure's services as they are, in its commands and subscriptions (the `add-service` skill).
`src/app/layer.ts` provides the stores; the entrypoint and `src/app/user.test_support.ts` each provide the rest, and a
service one of them lacks fails the typecheck.

## Tests

`program.test_arbitrary.ts` exports `state` (and `message`) generators, built from the domain's `*.test_arbitrary.ts`. A
parent's whole state is made with `stateOf(program, own, states)` (`home/program.test_arbitrary.ts`); a program that
reads an `input` is tested alone by `Tea.standalone` (`expiration/program.test_arbitrary.ts`, `alone`).
`program.test.ts` checks, with `assertProperty` and `outcomesOf` (`#libs/testing/update.test_support.ts`), as the
guide's "Testing" says:

- `update` is total and deterministic;
- the view sends what `update` accepts, all of it, and acts once when sent twice: `dispatchViolations(program.update, {
  state, held, candidates, repeatable, inert, withheld })`, `held` being what
  `messagesSentBy(view, makeViewModel(state))` sends, and `candidates` the values of a record checked with
  `satisfies Candidates<Message>` (`#libs/testing/update.test_support.ts`), so that a new message must be
  listed (an array will do for a program of few messages, as About);
- a message the view fills is accepted whatever its value, with values fast-check draws;
- one test per message, asserting by value the next state, the commands, the events and what the step tells; a rejection
  as `Tea.reject` itself, never as "state unchanged"; a message that cannot arrive as `toThrow(Tea.InvariantDefect)`,
  its pairs of state and message skipped elsewhere;
- the keys `program.subscriptions(state)` lists in each state, its children's among them;
- what an external message does (`applyAll(program.external, [message], state)`) and what `program.output(state)` says;
- a message of a child drawn by its instance is built with the instance, and one for another instance is rejected; the
  `candidates` of a child that is not there are left out;
- the arbitraries cover every variant of the state.

A child whose view only draws pieces the parent places (the date) has them drawn together in its own `program.test.ts`.

## A program two programs use

What two programs have in common moves up, or is written twice, as `AGENTS.md` says ("Shared things move up"): never a
module of view model fragments, or of view pieces generic in the caller's message. When what they share is a whole
program, it moves as it is into the root's `programs/<program>/`, whatever the depth of its users, so that a third user
elsewhere moves nothing. Each declares it as a child, through `#app/programs/<program>/program.ts` and `view.tsx`.

It knows nothing of who contains it. A change made for one user that the other cannot take is a sign that they share
less than a program. The root's are `snackbar` (generic in its notice, `make<Notice>()`, a child of `Home`,
`AddProducts` and `EditProduct`) and `expiration` (the date typed on the keypad and the setting of its order, a child of
`AddProducts` and `EditProduct`).

## A page of the root

Home is always there, and at most one page is shown over it, a child that is there while the root's state shows it
(`maybePage`): each visit is another instance, whose state goes with it. Covered, Home keeps its state and receives its
completions, but its subscriptions stop (`listening`), it is hidden from a screen reader, takes no touch, and its
requests to show a page are dropped: two taps in one frame would otherwise open a second page in the first one's place.

To add one:

1. In `src/app/program.ts`: the child, with `there` (`isShown('<Page>')`), or with `flags` and its `key` for a page that
   cannot start the same way every time; a case of `Page`, which carries the flags; its event in `onEvent` (`leave`);
   its view model, its instance and its `backLeaves` in `makeViewModel`.
2. In `src/app/view.tsx`: its view, keyed and sent to by its instance.
3. In `src/app/user.test_support.ts`: how a user reaches it, and what each of its subscriptions would send (`hearTime`,
   `hearOrder`).
4. In `src/app/program.test_arbitrary.ts`: the root's states with the page shown. The root's test checks the back button
   in them.

A page is shown from Home's event, as `show(page)`. What it starts from comes in that event (`EditProduct`: the product
tapped, and its id), never from another program's state. A page asks to be left with its event.

## Moving files

Update the paths in `scripts/cli.ts` and `package.json`, and the folders named in the documents.

# Motion

Motion is part of the brand's character, and it has two speeds that never mix.

## Two speeds

- **Answering a touch is always fast.** A control reacts within `--dur-touch`
  (60 to 120ms). No brand is calm enough to make a button feel late.
- **Changing a scene runs at the brand's tempo.** This is where character
  lives. `--dur-scene` and `--ease-in-out` come from the board: a calm brand
  dissolves over a second or more; a tool snaps in under 300ms.

## Rules

- Every moving thing has a reason the person could say out loud: it shows where
  something came from, what changed, or that a touch was felt.
- Movement under a finger (slider thumb, switch knob, a dragged sheet) follows
  the finger exactly while held, then settles on `--ease-spring`.
- Things arriving use `--ease-out`. Things leaving are quicker than things
  arriving, and use a plain ease-in or a fade.
- Animate `transform` and `opacity`. Name the properties in every transition;
  never `transition: all`.
- Stagger only when order means something, and keep the total under half a
  second for anything the person is waiting on.
- No bounce unless the board is playful. No looped motion near text.
- Sound and haptics, if the product has them, are written down as notes in the
  spec ("a soft tick at each step"), since a web preview cannot play them.

## Reduced motion

Wrap non-essential movement in
`@media (prefers-reduced-motion: no-preference) { ... }`. With reduced motion
on, state changes still happen: they cut or cross-fade instead of travelling.

## Writing it down

Motion goes into tokens as durations and easings, and into each part's spec as
a short table:

| What | Property | Duration | Easing |
| --- | --- | --- | --- |
| Press | transform, box-shadow | `--dur-touch` | `--ease-out` |
| Knob travel | transform | `--dur-quick` | `--ease-spring` |

# flip-bo rules

flip-bo is a two-player, pass-and-play card game. Each player builds [runs](#more-on-runs) on shared **table piles**, manages a hidden **personal deck**, and uses **scratch piles** to stash cards and end their turn. The first player to empty their personal deck wins.

The canonical rules below match the game engine (`stdRules`). The web app can vary pile count, hand size, deck size, and maximum card value within fixed limits; player count stays at two and the number of scratch piles always equals the number of table piles.

## Board layout

Pass-and-play uses a fixed screen layout. **Player 2** on top, **Player 1** on bottom.

```ascii
+-----------------------------------------------------------------------+
|  PLAYER 2               scratch                         hand          |
|  +------+      +----+ +----+ +----+ +----+        +---------------+   |
|  | deck |      | S1 | | S2 | | S3 | | S4 |        |   (hidden)    |   |
|  | (##) |      +----+ +----+ +----+ +----+        |               |   |
|  +------+                                         +---------------+   |
|                                                                       |
|                      table piles                                      |
|              +----+ +----+ +----+ +----+              +------+        |
|              | T1 | | T2 | | T3 | | T4 |              | draw |        |
|              +----+ +----+ +----+ +----+              | (##) |        |
|                                                       +------+        |
|                                                                       |
|                                                                       |
|  +------+                                         +---------------+   |
|  | deck |      +----+ +----+ +----+ +----+        | (visible to ) |   |
|  | (##) |      | S1 | | S2 | | S3 | | S4 |        | (  holder   ) |   |
|  +------+      +----+ +----+ +----+ +----+        +---------------+   |
|  PLAYER 1               scratch                         hand          |
+-----------------------------------------------------------------------+

Legend
  deck   - Player deck (count)
  (##)
  draw   - Draw pile (count)
  (##)
  S1..S4 - Scratch piles (face-up)
  T1..T4 - Table piles (face-up)
```

The **discard pile** is not shown on the board. When the draw pile runs out, discarded cards are shuffled to form a new draw pile (see [Drawing](#drawing)).

## More on runs

Each sign builds in its own direction:

| Sign | Starts at | Builds     | Ends at |
| ---- | --------- | ---------- | ------- |
| `+`  | `+1`      | ascending  | `+MAX`  |
| `-`  | `-MAX`    | descending | `-1`    |

A **sign change** puts the opposite sign of the same value on top (e.g. `-5` on `+5`), and the run continues in the new sign's direction.

Example with `MAX = 12`: `+1`, `+2`, `+3`, `-3`, `-2`, `+2`, `+3`, …

## Cards

- every card has
  - **sign** - `+`/`-`
  - **value** - `1`...maximum (default: `12`)
- the deck contains multiple copies of each (`+`/`−`) pair at each value
- only the **top card** of each pile can be played

## Turns

- round-robin style
- play as many valid cards as possible
- end turn by placing a card from your hand into a scratch pil

## Setup

At the start of a game

1. Each player receives two random collections

   | Collection        | Default size | Visibility                                   |
   | ----------------- | ------------ | -------------------------------------------- |
   | **Hand**          | 5 cards      | Only that player                             |
   | **Personal deck** | 25 cards     | Face-down queue; only the top card is public |

2. Piles

   | Pile        | Owner              | Default count               | Starts                      |
   | ----------- | ------------------ | --------------------------- | --------------------------- |
   | **Table**   | Shared             | 4                           | Empty                       |
   | **Scratch** | Each player        | 4 (one slot per table pile) | Empty                       |
   | **Draw**    | Shared             | —                           | Remaining stock (face-down) |
   | **Discard** | Shared (off-board) | —                           | Empty                       |

3. **Player 1** takes the first turn. At the beginning of each turn, that player draws randomly from the draw pile until they hold the maximum hand size (or the draw pile is exhausted; see [drawing](#drawing)).

## What a player can see

- only their **hand**
- every player's deck and **scratch** piles
  - **top card only**
  - how many cards remain
- every **table** pile (only top card showing at any given time)

### What a player cannot see

- **draw pile**
- **discard pile**
- **other players’ hands**
- every **non-top** card in player decks

## Table piles — playing a card

On your turn you may play cards from your **hand**, the **top of your personal deck**, or the **top of any of your scratch piles** onto a table pile, if the play is legal.

A play on a table pile is legal when:

| Pile top  | Legal play                                   |
| --------- | -------------------------------------------- |
| **Empty** | `+1` or `-MAX`                               |
| **`+n`**  | `+(n+1)` (ascending), or `-n` (sign change)  |
| **`-n`**  | `-(n-1)` (descending), or `+n` (sign change) |

When a run reaches its end (`+MAX` or `-1`), that pile **clears**: every card on it moves to the **discard pile**, and the pile is empty again (so the next play there must be `+1` or `-MAX`).

If you could take the same card from more than one place, the game spends it in this order: **deck top**, then **hand**, then **scratch top**.

## Scratch piles — ending your turn

Each player has one scratch pile per table-pile slot. They work like personal staging areas: cards you place here stay face up; only the **top** card of each scratch pile can be played or discarded later.

To **end your turn**, you must **discard** exactly one card onto one of **your** scratch piles. You may discard from your **hand** or from the **top of a scratch pile**—not from your personal deck.

After you discard:

1. Turn passes to the other player.
2. The next player refills their hand (see [Drawing](#drawing)) and may begin playing.

During one turn you may play **any number** of legal table plays, then finish with **one** discard to scratch. You cannot play on the table after you have discarded.

## Drawing

At the start of your turn (and in some cases after you play your last hand card), you draw until your hand size reaches the limit or you cannot draw more.

- Cards are drawn only from the **draw** pile.
- When the draw pile is empty, the entire **discard** pile is shuffled once and becomes the new draw pile; the discard pile is then empty.
- If both draw and discard are empty, you simply keep the cards you have.

## Winning

You win once you exhaust your **deck**. Hand and scratch piles do not need to be empty.

## Turn summary

1. **Draw** up to the hand limit.
2. **Play** zero or more cards onto table piles (from hand, deck top, or scratch tops).
3. **Discard** one card to a scratch pile to pass the turn.

## Default parameters

| Setting                  | Default                 |
| ------------------------ | ----------------------- |
| Players                  | 2                       |
| Table piles              | 4                       |
| Scratch piles per player | 4 (same as table piles) |
| Hand size                | 5                       |
| Personal deck size       | 25                      |
| Maximum card value       | 12                      |
| Copies per (+/−) value   | 4                       |

Custom games in the app may change pile count, hand size, deck size, and maximum value within the options shown in the game setup menu; all other rules stay the same.

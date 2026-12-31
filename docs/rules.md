# flip-bo rules

flip-bo is a two-player, pass-and-play card game. Each player builds [runs](#more-on-runs) on shared **table piles**, manages a hidden **deck**, and uses **scratch piles** to stash cards and end their turn. The first player to empty their deck wins.

The canonical rules below match the game engine (`stdRules`). The web app can vary pile count, hand size, deck size, and maximum card value within fixed limits; player count stays at two and the number of scratch piles always equals the number of table piles.

## Board layout

Pass-and-play uses a fixed screen layout. **Player 2** on top, **Player 1** on bottom (player order is determined by lowest deck card).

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

The **discard** pile is not shown on the board. When the **draw** pile runs out, discarded cards are shuffled to form a new draw pile (see [drawing](#drawing)).

## More on runs

Each sign builds in its own direction

| Sign | Starts at | Builds                    |
| ---- | --------- | ------------------------- |
| `+`  | `+1`      | ascending: `+1`...`+MAX`  |
| `-`  | `-MAX`    | descending: `-MAX`...`-1` |

A **sign** change puts the opposite sign of the same value on top (e.g. `-5` on `+5`), and the run continues in the new sign's direction.

Example with `MAX >= 4`: `+1`, `+2`, `+3`, `-3`, `-2`, `+2`, `+3`, ...

## Setup

At the start of a game

1. Each player receives two random collections

   | Collection | Starts |
   | ---------- | :----: |
   | **Hand**   |   5    |
   | **Deck**   |   25   |

2. Piles

   | Pile        | Owner       | Starts                      |
   | ----------- | ----------- | --------------------------- |
   | **Table**   | Shared      | Empty                       |
   | **Scratch** | Each player | Empty                       |
   | **Draw**    | Shared      | Remaining stock (face-down) |
   | **Discard** | Shared      | Empty                       |

3. **Player 1** takes the first turn. At the beginning of each player's turn, they draw randomly from the draw pile until they hold the maximum hand size (see [drawing](#drawing)).

## Cards

- every card has
  - **sign** - `+`/`-`
  - **value** - `1`...`MAX` (default `12`)
- the deck contains multiple copies of each (`+`/`−`) pair at each value
- only the **top card** of each player deck or scratch pile can be played

## Game play

### Turns

- round-robin style
- [play](#playing-a-card) as many valid cards as possible
- [end turn](#ending-your-turn)

#### Ending your turn

Place a card from your hand into one of your scratch piles.

### What a player can see

- their own hand
- every player's deck
  - top card only
  - how many cards remain
- every player's scratch piles
- every table pile (only top card showing)

### What a player cannot see

- draw pile
- discard pile
- other player's hand
- every non-top card in every player deck

## Playing a card

### Table pile

A play on a table pile is _legal_ when:

| Pile top  | Legal play                                   |
| --------- | -------------------------------------------- |
| **Empty** | `+1` or `-MAX`                               |
| **`+n`**  | `+(n+1)` (ascending), or `-n` (sign change)  |
| **`-n`**  | `-(n-1)` (descending), or `+n` (sign change) |

When a run reaches its end (`+MAX` or `-1`), that pile **clears**

- every card in it moves to the **discard** pile
- the pile becomes empty again

### Scratch piles

Each player has one scratch pile per table pile slot. They work like personal staging areas:

- cards you place here stay face up
- only the top card of each scratch pile can be played

To end your turn, you _must_ place one card from your hand to one of your scratch piles.

During one turn you may play any number of legal table plays, then finish with one scratch.

## Drawing

At the start of your turn (and after playing your last hand card), you draw until your hand size reaches the limit or you cannot draw more.

- Cards are drawn only from the **draw** pile.
- When the draw pile is empty, the entire **discard** pile is shuffled and becomes the new draw pile.
- If both draw and discard are empty, you simply keep the cards you have.

## Winning

You win once you empty your player **deck**.

## Default parameters

| Setting                  | Default |
| ------------------------ | :-----: |
| Players                  |    2    |
| Table piles              |    4    |
| Scratch piles per player |    4    |
| Hand size                |    5    |
| Personal deck size       |   25    |
| Maximum card value       |   12    |
| Copies per (+/−) value   |    4    |

Custom games in the app may change pile count, hand size, deck size, and maximum value within the options shown in the game setup menu; all other rules stay the same.

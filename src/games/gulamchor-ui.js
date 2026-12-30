// Gulam Chor table UI — every Gulam-Chor-specific rendering decision lives
// here. app.js is the shell (chrome, routing, toasts, scores, events); this
// module supplies the parts only this game knows how to draw.
//
// Render hooks receive `ctx`, the shell-provided helper bundle:
//   {h, cardEl, nameOf, optionRow, v, myHand, lobby, me, isHost, draw}
// See games/index.js for the full game-module contract.

import * as gulamchor from '../gulamchor.js';

// Ephemeral UI state, never on the wire: which rank is selected for a slap,
// and which cards/piles this table has already shown us (so arrivals
// animate exactly once, including across a re-render).
let selRank = null;
let seenHand = new Set();
let seenPiles = new Set();
let lastRound = -1;
let selectionHandSignature = '';

export const gulamChorGame = {
  id: gulamchor.GAME_ID,
  name: gulamchor.GAME_NAME,
  tagline: '2+ players · Pagat Old Maid or Gulam Chor house',
  motif: '♠',
  engine: gulamchor,

  /** How-to-play content: the home panel and the table's "?" help sheet both
   *  render these sections. Contract: non-empty array of {h, p} (see
   *  test/registry.test.js). */
  rules: [
    {
      h: 'Pagat Old Maid profile',
      p: 'Remove one queen from a standard deck, leaving 51 cards. Deal and play clockwise; the dealer begins. Everyone discards pairs immediately. On your turn, offer your cards face down to the player on your left, who draws one and discards any resulting pair. The drawer then offers to their left. Empty hands are safe; the final holder of the odd queen loses. Choose the reversed option to make that holder win, or a jack to play Black Peter.',
    },
    {
      h: 'Pagat pack variants',
      p: 'Special paired packs contain matching pairs plus one odd OLD card (31 or 37 cards). Schwarzer Peter uses a 32-card pack with the black jack removed, or a special paired pack with one PETER card. Papaz Kaçtı removes three Kings from a standard deck, leaving 49 cards and one odd King; play runs anti-clockwise and offers to the right. Choose penalty points to five, or eliminate the odd-King holder until one survivor remains.',
    },
    {
      h: 'How long a match runs',
      p: 'Standard and Papaz elimination play lasts the chosen number of rounds. Papaz penalty play ignores the rounds selector: the match ends the moment any player reaches five odd-card points, and the fewest points at that moment wins.',
    },
    {
      h: 'Gulam Chor house goal',
      p: 'End a round with no cards, or hold the fewest when it ends. Whoever is still holding cards when everyone else is out is the Gulam Chor and takes the point.',
    },
    {
      h: 'Your turn',
      p: 'Draw one card from the player on your right — the Draw button names them. On a manual table a matching draw stops the turn: slap the pair down, or keep the card buried in your hand.',
    },
    {
      h: 'Making pairs',
      p: 'A pair is two cards of one rank, and on a manual table it is YOUR move. Tap two of a kind in your hand to slap them down; a matching draw opens the same decision face to face. Four of a kind lays two pairs. Prefer the old pace? Switch Pairing to Automatic in the lobby and pairs form the instant they match.',
    },
    {
      h: 'Pairs at the deal',
      p: 'Before the first draw, everyone lays down pairs already in their hand. A table that opens with a dozen pairs on it is normal.',
    },
    {
      h: 'Out and safe',
      p: 'Empty your hand and you are out and safe for the rest of the round. You are dealt back in at the next round.',
    },
    {
      h: 'The hidden card',
      p: 'One card leaves the deck face down — classically a jack; “Random card” (julaamchor) hides any card. It is revealed when the round ends.',
    },
    {
      h: 'The J♠ opening (variant)',
      p: 'With “Opening: J♠ dealt” nothing is removed: all 52 cards go out, the holder of the jack of spades discards it face up and opens, and play starts at their right. Three jacks stay in play — two will pair, one never does — and that odd jack decides the round exactly like the hidden card does.',
    },
    {
      h: 'Scoring',
      p: 'The Gulam Chor gets 1 point, everyone else 0. After the chosen rounds (1, 3 or 5), fewest points wins the match. A tied score goes to the earliest seat in table order.',
    },
    {
      h: 'Endgame reveal',
      p: 'When the round ends, the hidden card and the remaining chor hand are revealed together. During play, only hand counts and public pairs are visible.',
    },
  ],

  /** Strategy copy, rendered under the rules sections. Ideas in our own
   *  words; the registry gate validates the shape when a game provides any. */
  tips: [
    'One card decides every round: the hidden card removes a copy, so its rank is left with a single leftover that no draw can ever pair. Whoever holds it when the dust settles is the Gulam Chor.',
    'Count in the open. Piles and pair announcements are public — a rank whose copies keep surfacing without a fourth is the hidden rank, and its leftover singleton is the doom you are steering around.',
    'If the odd card is yours, thin is fast. It can leave your hand only by being picked, and a pick finds it with odds of one in n — so a thinner hand hands the doom on sooner. Do not fear being drawn from.',
    'A buried pair is a bomb. Keep a drawn match and later slap four of a kind in one move — two pairs, four cards gone, and the table never saw it coming.',
  ],

  eventText(ev, ctx) {
    switch (ev.t) {
      case 'deal':
        return ctx.tVar('Round {n} dealt', {n: ev.round});
      case 'out':
        return ctx.tVar('{name} is out and safe', {name: ctx.nameOf(ev.pid)});
      case 'pair':
        return ctx.tVar('{name} made a pair of {rank}s', {name: ctx.nameOf(ev.pid), rank: ev.rank});
      case 'draw':
        return ctx.tVar('{name} drew from {from}', {
          name: ctx.nameOf(ev.pid),
          from: ctx.nameOf(ev.from),
        });
      case 'keep':
        return ctx.tVar('{name} kept the drawn card', { name: ctx.nameOf(ev.pid) });
      case 'open':
        return ctx.tVar('{name} discarded the J♠ and opened', {name: ctx.nameOf(ev.pid)});
      case 'chor':
        return ctx.v?.options?.ruleset === 'pagat'
          ? ctx.tVar('{name} holds the odd card', {name: ctx.nameOf(ev.pid)})
          : ctx.tVar('{name} is the Gulam Chor!', {name: ctx.nameOf(ev.pid)});
      case 'eliminated':
        return ctx.tVar('{name} was eliminated with the odd King', {name: ctx.nameOf(ev.pid)});
      case 'void':
        return ctx.tVar('Round voided ({reason}) — will be redealt', {reason: ev.reason});
      case 'end':
        return ev.reason === 'players'
          ? ctx.t('Match ended — not enough connected players')
          : ctx.t('Match over');
      default:
        return ev.t;
    }
  },

  /** Map public events to local audio cues. */
  audioCue(ev) {
    switch (ev.t) {
      case 'deal': return 'deal';
      case 'out': return 'win';
      case 'pair': return 'play';
      case 'draw': return 'draw';
      case 'keep': return 'keep';
      case 'open': return 'discard';
      case 'chor': return 'error';
      case 'eliminated': return 'error';
      case 'void': return 'error';
      case 'end': return 'end';
      default: return null;
    }
  },

  /** Host-only option controls for the lobby, driven by the engine schema. */
  lobbyControls(ctx) {
    if (!ctx.isHost) return [];
    const opts = ctx.lobby?.options ?? ctx.v?.options ?? {};
    return [
      ctx.h(
        'div',
        {class: 'panel'},
        ...this.engine.OPTIONS_SCHEMA.map((o) =>
          ctx.optionRow(o.label, o.key, opts[o.key] ?? o.default, o.choices)
        )
      ),
    ];
  },

  /** Return an existing pair action for a manual two-of-a-kind gesture. */
  gestureAction(ctx, card, _zone, index) {
    const v = ctx.v;
    const hand = ctx.myHand ?? [];
    if (
      ctx.spectator ||
      v.phase !== 'playing' ||
      v.turnPlayerId !== ctx.me ||
      ctx.window ||
      (v.options?.pairing ?? 'manual') === 'auto' ||
      !card ||
      hand[index] !== card
    ) {
      return null;
    }
    const pair = hand.filter((c) => c.rank === card.rank).length >= 2;
    return pair ? {type: 'PAIR', rank: card.rank} : null;
  },

  /** Banner + slap decision + hand + piles — the panels a live round shows. */
  playPanels(ctx) {
    const v = ctx.v;
    const myTurn = v.turnPlayerId === ctx.me;
    const manual = (v.options?.pairing ?? 'manual') !== 'auto';
    const win = ctx.window;
    const iAmWaiting = ctx.lobby?.players?.find((p) => p.playerId === ctx.me)?.waiting;
    if (v.round !== lastRound) {
      lastRound = v.round;
      seenHand = new Set();
      seenPiles = new Set();
      selRank = null;
      selectionHandSignature = '';
    }
    const handSignature = ctx.myHand.map((c) => c.id ?? `${c.rank}${c.suit}`).join('|');
    if (handSignature !== selectionHandSignature) {
      selRank = null;
      selectionHandSignature = handSignature;
    }
    if (!(myTurn && manual && !win)) selRank = null;
    // Ranks with two or more in hand are slap-ready: dashed green until tapped.
    const counts = {};
    for (const c of ctx.myHand) counts[c.rank] = (counts[c.rank] ?? 0) + 1;
    const pairable =
      myTurn && manual && !win ? new Set(Object.keys(counts).filter((r) => counts[r] >= 2)) : new Set();
    // Tap two of a kind to slap. Direct DOM class swaps keep it instant;
    // the state change (or its rejection) re-renders anyway.
    const tap = (btn) => {
      const rank = btn.dataset.rank;
      const cur = document.querySelector('.tapcard.sel');
      if (cur === btn) {
        cur.classList.remove('sel');
        selRank = null;
        return;
      }
      if (cur && cur.dataset.rank === rank) {
        selRank = null;
        ctx.submit({type: 'PAIR', rank});
        return;
      }
      if (cur) cur.classList.remove('sel');
      btn.classList.add('sel');
      selRank = rank;
    };
    return [
      myTurn
        ? ctx.h(
            'div',
            {class: 'banner mine'},
            ctx.h('span', {
              text: win
                ? 'The draw matches — decide'
                : `Your turn — pick a card from ${ctx.nameOf(v.drawableFrom)}`,
            })
          )
        : ctx.h(
            'div',
            {class: 'banner'},
            ctx.h('span', {text: ctx.tVar('Waiting for {name}…', {name: ctx.nameOf(v.turnPlayerId)})})
          ),
      win
        ? ctx.h(
            'div',
            {class: 'panel slap-panel', 'data-layout': 'actions'},
            ctx.h('div', {class: 'panel-title', text: 'Your draw matches a card in hand'}),
            ctx.h(
              'div',
              {class: 'slap-row'},
              ctx.cardEl(win.card, 'dealt'),
              ctx.h('span', {class: 'slap-plus', text: '+'}),
              ctx.cardEl(ctx.myHand.find((c) => c.rank === win.rank) ?? win.card)
            ),
            ctx.h(
              'div',
              {class: 'slap-actions'},
              ctx.h(
                'button',
                {class: 'btn slap', onclick: () => ctx.submit({type: 'PAIR', rank: win.rank})},
                `Slap the ${win.rank}s!`
              ),
              ctx.h(
                'button',
                {class: 'btn ghost', onclick: () => ctx.submit({type: 'KEEP'})},
                'Keep it buried'
              )
            )
          )
        : null,
      // The thrill: the target's hand as a fan of tappable backs. Identities
      // stay hidden — handCounts is all the wire carries — but the tap picks.
      myTurn && !win && v.drawableFrom && (v.handCounts?.[v.drawableFrom] ?? 0) > 0
        ? ctx.h(
            'div',
            {class: 'panel', 'data-layout': 'actions'},
            ctx.h('div', {
              class: 'panel-title pick-title',
              text: ctx.tVar("{name}'s hand · pick one", {name: ctx.nameOf(v.drawableFrom)}),
            }),
            ctx.h(
              'div',
              {class: 'pick'},
              ...Array.from({length: v.handCounts[v.drawableFrom]}, (_, i) =>
                ctx.h('button', {
                  class: 'card back pick',
                  title: 'Pick this card',
                  'aria-label': `Pick card ${i + 1} of ${v.handCounts[v.drawableFrom]}`,
                  onclick: () => ctx.drawAt(i),
                })
              )
            ),
            ctx.h('div', {
              class: 'muted small',
              text: 'Blind pick — the rank only matters once it lands in your hand.',
            })
          )
        : null,
      ctx.h(
        'div',
        {class: 'panel', 'data-layout': 'hand'},
        ctx.h('div', {
          class: 'panel-title',
          text: ctx.spectator
            ? ctx.t('Watching the table')
            : ctx.tVar('Your hand · {n}', {n: ctx.myHand.length}),
        }),
        ctx.spectator
          ? ctx.h('div', {
              class: 'muted small',
              text: 'You are watching — a seat is yours from the next match.',
            })
          : null,
        pairable.size
          ? ctx.h('div', {class: 'muted small', text: 'Tap two of a kind to slap the pair down'})
          : null,
        ctx.myHand.length
          ? ctx.h(
              'div',
              {class: 'hand', 'data-hand-fan': 'true', 'data-scroll-key': 'hand'},
              ...ctx.myHand.map((c, i) => {
                const fresh = !seenHand.has(c.id);
                seenHand.add(c.id);
                const cls = [fresh ? 'dealt' : '', pairable.has(c.rank) ? 'pairable' : '']
                  .filter(Boolean)
                  .join(' ');
                const face = ctx.cardEl(c, cls);
                if (!(myTurn && manual && !win)) return face;
                return ctx.h(
                  'button',
                  {
                    class: 'tapcard',
                    'data-rank': c.rank,
                    'data-gesture-index': i,
                    'aria-label': `Select ${c.rank} of ${c.suit}`,
                    onclick: (ev) => tap(ev.currentTarget),
                  },
                  face
                );
              })
            )
          : ctx.h('div', {
              class: 'muted',
              text: ctx.spectator
                ? 'Hands stay hidden from watchers.'
                : iAmWaiting
                  ? 'Sitting out this round — you are dealt in at the next one'
                  : 'No cards — you are safe this round',
            })
      ),
      ctx.h(
        'div',
        {class: 'panel', 'data-table-area': 'gulam', 'data-scroll-key': 'table'},
        ctx.h('div', {
          class: 'panel-title',
          text: ctx.tVar('Pairs on the table · {n}', {n: v.piles.length}),
        }),
        v.piles.length
          ? ctx.h(
              'div',
              {class: 'piles pile-strip', 'data-pile-strip': 'true'},
              ...v.piles.map(([rank, s0, s1]) => {
                const key = `${rank}${s0}${s1}`;
                const fresh = !seenPiles.has(key);
                seenPiles.add(key);
                return ctx.h(
                  'span',
                  {class: 'pile'},
                  ctx.cardEl({rank, suit: s0}, fresh ? 'slap small' : 'small'),
                  ctx.cardEl({rank, suit: s1}, fresh ? 'slap small' : 'small')
                );
              })
            )
          : ctx.h('div', {class: 'muted', text: 'None yet'}),
        ctx.h(
          'div',
          {class: 'hidden-row'},
          ctx.h('span', {
            class: 'muted small',
            text: v.opening ? `Opened by ${ctx.nameOf(v.opening.pid)}:` : 'Hidden card:',
          }),
          v.opening
            ? ctx.cardEl(v.opening.card, 'reveal')
            : v.hiddenCard
              ? ctx.cardEl(v.hiddenCard, 'reveal')
              : ctx.h('span', {class: 'card back'})
        )
      ),
    ];
  },

  /** Chor reveal, hidden card, winner — what a finished round shows. */
  overPanels(ctx) {
    const v = ctx.v;
    const parts = [];
    if (v.chorPlayerId) {
      const pagat = v.options?.ruleset === 'pagat';
      const papaz = v.options?.variant === 'papaz';
      const pagatRules = pagat || Boolean(v.options?.variant && v.options?.variant !== 'standard');
      parts.push(
        ctx.h(
          'div',
          {class: 'banner chor'},
          ctx.h('span', {
            text: papaz
              ? ctx.tVar('{name} {outcome}', {
                  name: ctx.nameOf(v.chorPlayerId),
                  outcome: v.options?.papazMode === 'eliminate' ? 'was eliminated with the odd King' : 'received one penalty point',
                })
              : pagatRules
                ? ctx.tVar('{name} holds the odd card — {outcome}', {
                    name: ctx.nameOf(v.chorPlayerId),
                    outcome: v.options?.outcome === 'win' ? 'reversed: wins' : 'loses',
                  })
                : ctx.tVar('{name} is the Gulam Chor!', {name: ctx.nameOf(v.chorPlayerId)}),
          }),
          v.chorHand?.length
            ? ctx.h('div', {class: 'hand'}, ...v.chorHand.map((c) => ctx.cardEl(c)))
            : null
        )
      );
    }
    if (v.hiddenCard) {
      parts.push(
        ctx.h(
          'div',
          {class: 'panel'},
          ctx.h('div', {class: 'panel-title', text: v.options?.ruleset === 'pagat' || (v.options?.variant && v.options?.variant !== 'standard') ? 'Odd card was' : 'Hidden card was'}),
          ctx.cardEl(v.hiddenCard)
        )
      );
    }
    if (v.phase === 'matchOver') {
      parts.push(
        ctx.h(
          'div',
          {class: 'banner win'},
          ctx.h('span', {text: ctx.tVar('Winner: {name}', {name: ctx.nameOf(v.winnerId)})})
        )
      );
    }
    return parts;
  },

};
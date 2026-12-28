// Badam Saat table UI — same contract as gulamchor-ui.js. app.js is the
// shell (chrome, routing, toasts, scores, events); this module supplies the
// parts only this game knows how to draw: the four suit rows growing from
// their sevens, your own tappable hand, and the deal's point breakdown.

import * as badamSaat from '../badamsaat.js';
import {RANKS, SUITS} from '../cards.js';

const cardKey = (c) => `${c.rank}${c.suit}`;

export const badamSaatGame = {
  id: badamSaat.GAME_ID,
  name: badamSaat.GAME_NAME,
  tagline: '2–8 players · Pagat Fan Tan or Badam Saat house',
  motif: '♥',
  engine: badamSaat,

  /** Shell score panel wording: this game counts penalty points, not chors,
   *  and one hand is a deal. */
  roundNoun: 'Deal',
  scoreUnit: 'pts',

  rules: [
    {
      h: 'Pagat Fan Tan / Sevens profile',
      p: 'Use a standard 52-card deck with three to eight players. Deal and play clockwise; the player to the dealer’s left begins. Any seven starts its suit row, and only the next rank above or below an existing card may be added. Ace is high by default (2 through king, then ace). You must play if you can and pass only when no card fits. The first player to empty their hand wins the deal.',
    },
    {
      h: 'Pagat variations',
      p: 'Optional chip pool: everyone contributes one chip before the deal and each pass adds one; the winner collects the pool and one chip per opponent card. The fwend variant forces 7♥ first, requires 8 before 6 in every suit, and scores face-value penalties when someone empties their hand.',
    },
    {
      h: 'Badam Saat house goal',
      p: 'Be the first to play every card. Whoever goes out scores zero for the deal; everyone else adds up the cards left in hand as penalty points. Lowest total after the chosen deals wins the match.',
    },
    {
      h: 'The opening',
      p: 'All 52 cards are dealt — thirteen each at a four-handed table. Whoever holds the 7 of hearts must play it first; it opens the hearts row.',
    },
    {
      h: 'Building the rows',
      p: 'Each suit grows outward from its seven, one rank at a time — down to the ace, up to the king. A card is playable only as the next rank at either end of its row, or as a seven opening a fresh suit.',
    },
    {
      h: 'Play or pass',
      p: 'If any card in your hand fits a row, you must play one — and you choose which. Only when nothing fits may you pass.',
    },
    {
      h: 'Penalty points',
      p: 'Caught holding cards: the ace counts 1, numbers face value, picture cards 10 each — or 11 / 12 / 13 if the table chose strict ranks. A stranded king hurts.',
    },
    {
      h: 'Table policy',
      p: 'Two to eight players can join. If every remaining card is blocked and everyone passes, the deal is void and redealt with scores unchanged, rather than awarding a winner when no legal play exists.',
    },
  ],

  tips: [
    'Hold your sevens unless a row is waiting behind one. A seven opens a suit for everyone — playing it early hands the whole table two new ends to build on.',
    'Block the ends. A card sitting at a row edge freezes everything beyond it: the 6 of diamonds keeps every low diamond off the table until it moves.',
    'Read the passes. A pass tells you which rank is holding a hand hostage — that suit is locked, and you may as well start dumping into it.',
    'Down to two cards? Stop optimising and dump your point cards. A king left in hand at the end costs more than the tempo you saved.',
  ],

  eventText(ev, ctx) {
    switch (ev.t) {
      case 'deal':
        return ctx.tVar('Deal {n} — all 52 cards dealt', {n: ev.round});
      case 'play':
        return ctx.tVar('{name} played {card}', {
          name: ctx.nameOf(ev.pid),
          card: `${ev.card.rank}${ev.card.suit}`,
        });
      case 'pass':
        return ev.chip
          ? ctx.tVar('{name} passed and added a chip to the pool', {name: ctx.nameOf(ev.pid)})
          : ctx.tVar('{name} passed', {name: ctx.nameOf(ev.pid)});
      case 'out':
        if (ctx.v?.options?.pool === 'on') return ctx.tVar('{name} went out — collects the chip pool', {name: ctx.nameOf(ev.pid)});
        if (ctx.v?.options?.fwend === 'on') return ctx.tVar('{name} went out — opponents pay face-value penalties', {name: ctx.nameOf(ev.pid)});
        return ctx.v?.options?.ruleset === 'pagat' && ctx.v?.options?.scoring === 'win'
          ? ctx.tVar('{name} went out — wins the deal', {name: ctx.nameOf(ev.pid)})
          : ctx.tVar('{name} went out — 0 this deal', {name: ctx.nameOf(ev.pid)});
      case 'void':
        return ctx.t('Deadlock — deal voided, will be redealt');
      case 'end':
        return ctx.t('Match over');
      default:
        return ev.t;
    }
  },

  /** Map public events to local audio cues. */
  audioCue(ev) {
    switch (ev.t) {
      case 'deal': return 'deal';
      case 'play': return 'play';
      case 'pass': return 'pass';
      case 'out': return 'win';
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

  /** Return a legal single-card play for an upward hand gesture. */
  gestureAction(ctx, card, _zone, index) {
    const v = ctx.v;
    const hand = ctx.myHand ?? [];
    if (
      ctx.spectator ||
      v.phase !== 'playing' ||
      v.turnPlayerId !== ctx.me ||
      !card ||
      hand[index] !== card
    ) {
      return null;
    }
    const legal = badamSaat.legalCards(hand, v.layout, v.firstPlay, v.options);
    const playable = legal.some((c) => c.rank === card.rank && c.suit === card.suit);
    return playable ? {type: 'PLAY', card: hand[index]} : null;
  },

  /** Banner + the four rows + your hand — the panels a live deal shows. */
  playPanels(ctx) {
    const v = ctx.v;
    const myTurn = v.turnPlayerId === ctx.me;
    const legal = myTurn ? badamSaat.legalCards(ctx.myHand, v.layout, v.firstPlay, v.options) : [];
    const playable = new Set(legal.map(cardKey));
    return [
      myTurn
        ? ctx.h(
            'div',
            {class: 'banner mine'},
            ctx.h('span', {
              text: legal.length
                ? 'Your turn — play a card from your hand'
                : 'Nothing in your hand fits — pass',
            }),
            legal.length
              ? null
              : ctx.h(
                  'button',
                  {class: 'btn small', onclick: () => ctx.submit({type: 'PASS'})},
                  'Pass'
                )
          )
        : ctx.h(
            'div',
            {class: 'banner'},
            ctx.h('span', {text: ctx.tVar('Waiting for {name}…', {name: ctx.nameOf(v.turnPlayerId)})})
          ),
      // The table: four rows, each growing outward from its seven. Locked
      // suits are dimmed; a seven in your hand opens one wherever it sits.
      ctx.h(
        'div',
        {class: 'panel', 'data-table-area': 'badam', 'data-scroll-key': 'table'},
         ctx.h('div', {class: 'panel-title', text: 'Table rows'}),
         v.options?.pool === 'on'
           ? ctx.h('div', {class: 'muted small', text: ctx.tVar('Chip pool · {n} chips', {n: v.pool ?? 0})})
           : null,
        ctx.h(
          'div',
          {class: 'rows'},
          ...SUITS.map((s) => {
            const row = v.layout[s];
            if (!row) {
              return ctx.h(
                'div',
                {class: 'row locked'},
                ctx.h('span', {class: 'suit', text: s}),
                ctx.h('span', {class: 'muted small', text: 'locked — a seven opens it'})
              );
            }
            const cards = [];
            const ranks = badamSaat.rankOrder(v.options);
            for (let i = row[0]; i <= row[1]; i++) cards.push(ctx.cardEl({rank: ranks[i], suit: s}, 'small'));
            return ctx.h(
              'div',
              {class: 'row'},
              ctx.h('span', {class: 'suit', text: s}),
              ...cards
            );
          })
        )
      ),
      // Your hand: playable cards keep the play glow; every other card stays
      // fully visible while it is your turn.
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
        ctx.myHand.length
          ? ctx.h(
              'div',
              {class: 'hand', 'data-hand-fan': 'true', 'data-scroll-key': 'hand'},
              ...ctx.myHand.map((c, i) =>
                myTurn && playable.has(cardKey(c))
                  ? ctx.h(
                      'button',
                      {
                        class: 'pickbtn',
                        title: 'Play this card',
                        'data-gesture-index': i,
                        onclick: () => ctx.submit({type: 'PLAY', card: c}),
                      },
                      ctx.cardEl(c, 'play')
                    )
                  : ctx.cardEl(c)
              )
            )
          : ctx.h('div', {
              class: 'muted',
              text: ctx.spectator ? 'Hands stay hidden from watchers.' : 'No cards — you went out!',
            })
      ),
    ];
  },

  /** Who went out, the deal's penalty breakdown, and the match winner. */
  overPanels(ctx) {
    const v = ctx.v;
    const parts = [];
    if (v.roundWinnerId) {
      const chipPool = v.options?.pool === 'on';
      const fwend = v.options?.fwend === 'on';
      const wins = !chipPool && !fwend && v.options?.ruleset === 'pagat' && v.options?.scoring === 'win';
      parts.push(
        ctx.h(
          'div',
          {class: 'banner win'},
          ctx.h('span', {
            text: chipPool
              ? ctx.tVar('{name} went out — collects the chip pool', {name: ctx.nameOf(v.roundWinnerId)})
              : fwend
                ? ctx.tVar('{name} went out — opponents pay face-value penalties', {name: ctx.nameOf(v.roundWinnerId)})
                : wins
                  ? ctx.tVar('{name} went out — wins the deal', {name: ctx.nameOf(v.roundWinnerId)})
                  : ctx.tVar('{name} went out — 0 this deal', {name: ctx.nameOf(v.roundWinnerId)}),
          })
        )
      );
    } else if (v.voided) {
      parts.push(
        ctx.h(
          'div',
          {class: 'banner'},
          ctx.h('span', {text: 'Deadlock — nobody could move; the deal is redealt, no points'})
        )
      );
    }
    if (v.phase === 'matchOver' && v.winnerIds?.length) {
      const names = v.winnerIds.map((p) => ctx.nameOf(p)).join(' & ');
      parts.push(
        ctx.h(
          'div',
          {class: 'banner win'},
          ctx.h('span', {text: v.winnerIds.length > 1 ? `Tied for the match: ${names}` : `Winner: ${names}`})
        )
      );
    }
    if (!v.voided) {
      parts.push(
        ctx.h(
          'div',
          {class: 'panel'},
          ctx.h('div', {
            class: 'panel-title',
            text: ctx.tVar('Deal {n} — cards left in hand', {n: v.round}),
          }),
          ctx.h(
            'div',
            {},
            ...Object.keys(v.handCounts).map((p) =>
              ctx.h(
                'div',
                {class: 'score-row'},
                ctx.h('span', {text: ctx.nameOf(p)}),
                ctx.h('span', {
                  class: v.roundWinnerId === p ? 'good-text' : '',
                  text: v.options?.pool === 'on'
                    ? `${(v.roundPoints[p] ?? 0) >= 0 ? '+' : ''}${v.roundPoints[p] ?? 0} chips`
                    : v.options?.fwend === 'on'
                      ? (v.roundWinnerId === p ? 'out — 0' : `+${v.roundPoints[p] ?? 0} pts`)
                      : v.options?.ruleset === 'pagat' && v.options?.scoring === 'win'
                        ? (v.roundWinnerId === p ? 'win +1' : '0 wins')
                        : (v.roundWinnerId === p ? 'out — 0' : `+${v.roundPoints[p] ?? 0} pts`),
                })
              )
            )
          )
        )
      );
    }
    return parts;
  },
};
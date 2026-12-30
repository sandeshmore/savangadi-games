// Rummy table UI. Selection is direct-DOM (tapcard + module-level set),
// the same trick Challenge uses: taps update the DOM instantly, submits
// read the set live, and the shell re-renders after every action.

import * as RU from '../rummy.js';
import {rummyPagatGame} from './rummy-pagat-ui.js';

const cardName = (c) => (c ? `${c.rank}${c.suit}` : '—');
// Occurrence-aware key: two decks mean identical rank+suit cards exist.
function keyedHand(hand) {
  const seen = new Map();
  return hand.map((c) => {
    const base = `${c.rank}|${c.suit}`;
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    return {card: c, key: `${base}|${n}`};
  });
}

let selected = new Set();
let selectedRound = -1;
let selectionHandSignature = '';
let selectionTurnKey = '';
let ui = {}; // live refs (buttons + hint) refreshed on each tap

// canDeclare backtracks over hand subsets; the render hot path calls it on
// every STATE/HAND, so memoize on the hand signature (order-independent). A
// handful of entries is enough: the whole hand plus the one-card-drop probe.
const declareCache = new Map();
function declareKey(hand, openCard, pureSequenceDown) {
  return `${openCard?.rank}|${openCard?.suit}|${pureSequenceDown ? 1 : 0}|${hand.map((c) => c.rank + c.suit).sort().join(',')}`;
}

function declareable(hand, openCard, pureSequenceDown = false) {
  const key = declareKey(hand, openCard, pureSequenceDown);
  if (declareCache.has(key)) return declareCache.get(key);
  const value = RU.canDeclare(hand, openCard, pureSequenceDown);
  if (declareCache.size > 8) declareCache.clear();
  declareCache.set(key, value);
  return value;
}

/** Index of a single selected card that can be the declare's finish discard:
 *  everything else in hand lies in melds, so declaring drops it to the pile. */
function finishDiscardIndex(hand, cards, openCard, pureSequenceDown) {
  if (cards.length !== 1 || hand.length <= 1) return -1;
  const index = hand.findIndex((c) => c === cards[0]);
  if (index < 0) return -1;
  return declareable(hand.filter((_, i) => i !== index), openCard, pureSequenceDown) ? index : -1;
}

function refresh() {
  const {hand} = ui;
  if (!hand) return;
  const cards = keyedHand(hand).filter((k) => selected.has(k.key)).map((k) => k.card);
  const openCard = ui.openCard;
  const leavesOne = cards.length >= 2 && hand.length - cards.length === 1;
  if (ui.meldBtn) {
    const ok = cards.length >= 2 && RU.isValidMeld(cards, openCard) && !leavesOne;
    ui.meldBtn.disabled = !ok;
  }
  if (ui.discardBtn) ui.discardBtn.disabled = cards.length !== 1 || hand.length <= 1;
  const finish = finishDiscardIndex(hand, cards, openCard, ui.pureSequenceDown ?? false);
  // Declare lights for a whole hand that lies in melds, and for one selected
  // card that can be the finish discard while the rest lies in melds.
  if (ui.declareBtn) {
    ui.declareBtn.disabled = !declareable(hand, openCard, ui.pureSequenceDown ?? false) && finish < 0;
  }
  if (ui.hint) {
    ui.hint.textContent =
      hand.length === 1
        ? 'Declare or meld — the last card cannot be discarded'
        : leavesOne
          ? 'That meld leaves one card — choose another meld or discard'
          : finish >= 0
            ? 'Declare: the selected card goes to the pile, the rest lies in melds'
            : cards.length === 0
              ? 'Tap cards to select a meld, or tap one to discard it'
              : RU.isValidMeld(cards, openCard)
                ? 'Meld ready — or discard a single card instead'
                : 'Not a meld: sequences are 2+ in suit, sets are 2–4 of a rank';
  }
}

const houseRummyGame = {
  id: RU.GAME_ID,
  name: RU.GAME_NAME,
  tagline: '2–10 players · house or Pagat Indian Rummy',
  motif: '🂡',
  engine: RU,

  roundNoun: 'Deal',
  scoreUnit: 'points (lowest wins)',

  rules: [
    {
      h: 'The goal',
      p: 'Meld every card into sequences and sets before anyone else. A sequence is two to thirteen cards in suit, Ace low or high; a set is two to four of a rank. The 2 of spades is the printed joker and the opening card’s rank is the wild joker for the whole deal — jokers fill gaps, but a winning declare still needs at least one pure, joker-free sequence of three or more cards.',
    },
    {
      h: 'A turn',
      p: 'Draw one card — from the stock or the open pile, then lay any complete melds, then discard one card. You cannot discard the card just drawn from the open pile, your last card, or leave only one card with a meld. To declare, select the card you want to throw and lay the rest: the thirteen remaining cards must lie entirely in melds, and one pure sequence — laid on this turn or an earlier one — is mandatory. Declaring without a selection melds all fourteen cards at once.',
    },
    {
      h: 'Scoring',
      p: 'The declarer takes a −52 bonus and everyone else pays the points left in hand: Ace, faces and jokers are 10, numbers are face value. Lowest total after the chosen deals wins the match. If the stock runs out, the deal ends with no bonus.',
    },
    {
      h: 'Source',
      p: 'Indian 13-card rummy (the two-deck app set): printed joker 2♠, wild joker from the open card, pure-sequence declare, −52 bonus.',
    },
  ],

  tips: [
    'Keep a pure sequence in reserve: an impure one is easy to build, but only a joker-free sequence of at least three cards unlocks a declare.',
    'Drawing the open pile is free information — the discard tells you which ranks are safe to chase.',
    'Count jokers: every joker you hold is a meld you cannot make pure, so trade them away when the deal turns.',
  ],

  eventText(ev, ctx) {
    switch (ev.t) {
      case 'deal':
        return ctx.tVar('Deal {n} — thirteen cards each', {n: ev.round});
      case 'draw':
        return ctx.tVar(
          ev.from === 'open' ? '{name} drew from the open pile' : '{name} drew from the stock',
          {name: ctx.nameOf(ev.pid)}
        );
      case 'meld':
        return ctx.tVar('{name} melded {cards}{pure}', {
          name: ctx.nameOf(ev.pid),
          cards: ev.cards.map(cardName).join(' '),
          pure: ev.pure ? ' (pure)' : '',
        });
      case 'discard':
        return ctx.tVar('{name} discarded {card}', {name: ctx.nameOf(ev.pid), card: cardName(ev.card)});
      case 'declare':
        return ctx.tVar('{name} declares — the deal is theirs!', {name: ctx.nameOf(ev.pid)});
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
      case 'draw': return 'draw';
      case 'meld': return 'meld';
      case 'discard': return 'discard';
      case 'declare': return 'win';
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
        ctx.h('div', {class: 'panel-title', text: ctx.t('Table options')}),
        ...RU.OPTIONS_SCHEMA.map((o) =>
          ctx.optionRow(o.label, o.key, opts[o.key] ?? o.default, o.choices)
        )
      ),
      ctx.h('div', {
        class: 'muted small',
        text: ctx.t('Two decks, thirteen cards each. Meld, discard, and declare before anyone else.'),
      }),
    ];
  },

  /** Discard one selected card, or submit the selected multi-card meld. */
  gestureAction(ctx, card, _zone, index) {
    const v = ctx.v;
    const hand = ctx.spectator ? [] : (ctx.myHand ?? []);
    if (
      ctx.spectator ||
      v.phase !== 'playing' ||
      v.turnPlayerId !== ctx.me ||
      v.turnPhase !== 'play' ||
      !card
    ) {
      return null;
    }
    const items = keyedHand(hand);
    const item = items[index];
    if (!item || item.card !== card) return null;
    const selectedCards = items.filter((k) => selected.has(k.key)).map((k) => k.card);
    const cards = selectedCards.length && selected.has(item.key) ? selectedCards : [item.card];
    if (cards.length === 1 && hand.length <= 1) return null;
    if (cards.length > 1 && hand.length - cards.length === 1) return null;
    return cards.length === 1 ? {type: 'DISCARD', card: item.card, index} : {type: 'MELD', cards};
  },

  playPanels(ctx) {
    const v = ctx.v;
    const hand = ctx.spectator ? [] : (ctx.myHand ?? []);
    const myTurn = v.turnPlayerId === ctx.me;
    const drawPhase = myTurn && v.turnPhase === 'draw';
    const playPhase = myTurn && v.turnPhase === 'play';
    const handSignature = keyedHand(hand).map((k) => k.key).join('|');
    const turnKey = `${v.round}:${v.turnPlayerId}:${v.turnPhase ?? ''}`;
    if (
      v.round !== selectedRound ||
      handSignature !== selectionHandSignature ||
      turnKey !== selectionTurnKey ||
      !playPhase
    ) {
      selected = new Set();
      selectedRound = v.round;
      selectionHandSignature = handSignature;
      selectionTurnKey = turnKey;
    }
    ui = {hand, openCard: v.openCard};
    const pureSequenceDown = (v.melds[ctx.me] ?? []).some((m) =>
      RU.isPureSequence(m.cards, v.openCard)
    );

    const drawBtn = (label, from, face, enabled = true) =>
      ctx.h(
        'button',
        {
          class: 'pickbtn',
          disabled: drawPhase && enabled ? undefined : '',
          onclick: () => ctx.submit({type: 'DRAW', from}),
        },
        face,
        ctx.h('span', {class: 'muted small', text: label})
      );

    const parts = [
      ctx.h(
        'div',
        {class: myTurn ? 'banner mine' : 'banner'},
        ctx.h('span', {
          text: drawPhase
            ? ctx.t('Your turn — draw from the stock or the open pile')
            : playPhase
              ? ctx.t('Your turn — meld, then discard (or declare)')
              : ctx.tVar('Waiting for {name}…', {name: ctx.nameOf(v.turnPlayerId)}),
        })
      ),
      ctx.h(
        'div',
        {class: 'panel', 'data-table-area': 'rummy-draw', 'data-scroll-key': 'table'},
        ctx.h('div', {class: 'panel-title', text: ctx.t('Draw')}),
        ctx.h(
          'div',
          {class: 'btn-row'},
          drawBtn(
            ctx.tVar('Stock · {n} left', {n: v.stockCount}),
            'stock',
            ctx.h('span', {class: 'card back'}),
            v.stockCount > 0
          ),
          v.openTop
            ? drawBtn(ctx.t('Open pile · top card'), 'open', ctx.cardEl(v.openTop))
            : ctx.h('div', {class: 'muted small', text: ctx.t('Open pile is empty')})
        )
      ),
    ];

    const melded = v.players.filter((p) => (v.melds[p] ?? []).length);
    if (melded.length) {
      parts.push(
        ctx.h(
          'div',
          {class: 'panel', 'data-table-area': 'rummy-melds', 'data-scroll-key': 'table'},
          ctx.h('div', {class: 'panel-title', text: ctx.t('Melds on the table')}),
          ...melded.map((p) =>
            ctx.h(
              'div',
              {class: 'score-row'},
              ctx.h('span', {text: ctx.nameOf(p)}),
              ctx.h(
                'div',
                {class: 'melds'},
                ...v.melds[p].map((m) => {
                  const pureSeq = RU.isPureSequence(m.cards, v.openCard);
                  return ctx.h(
                    'span',
                    {class: `meld${pureSeq ? ' pure' : ''}`, title: pureSeq ? 'pure sequence' : 'meld'},
                    ...m.cards.map((c) => ctx.cardEl(c, 'small'))
                  );
                })
              )
            )
          )
        )
      );
    }

    const hintNode = ctx.h('div', {class: 'muted small'});
    const meldBtn = ctx.h(
      'button',
      {
        class: 'btn',
        disabled: '',
        onclick: () => {
          const cards = keyedHand(hand).filter((k) => selected.has(k.key)).map((k) => k.card);
          if (!cards.length || !RU.isValidMeld(cards, v.openCard) || hand.length - cards.length === 1) return;
          ctx.submit({type: 'MELD', cards});
          selected = new Set();
        },
      },
      ctx.t('Meld selected')
    );
    const discardBtn = ctx.h(
      'button',
      {
        class: 'btn ghost',
        disabled: '',
        onclick: () => {
          const cards = keyedHand(hand).filter((k) => selected.has(k.key)).map((k) => k.card);
          if (cards.length !== 1 || hand.length <= 1) return;
          const index = hand.findIndex((card) => card === cards[0]);
          ctx.submit({type: 'DISCARD', card: cards[0], index});
          selected = new Set();
        },
      },
      ctx.t('Discard selected')
    );
    const declareBtn = ctx.h(
      'button',
      {
        class: 'btn slap',
        disabled: '',
        onclick: () => {
          const chosen = keyedHand(hand)
            .filter((k) => selected.has(k.key))
            .map((k) => k.card);
          const at = finishDiscardIndex(hand, chosen, v.openCard, pureSequenceDown);
          if (at >= 0) {
            ctx.submit({type: 'DECLARE', card: chosen[0], index: at, discard: chosen[0]});
          } else if (declareable(hand, v.openCard, pureSequenceDown)) {
            ctx.submit({type: 'DECLARE'});
          } else {
            return;
          }
          selected = new Set();
        },
      },
      ctx.t('Declare!')
    );
    ui.meldBtn = meldBtn;
    ui.discardBtn = discardBtn;
    ui.declareBtn = declareBtn;
    ui.pureSequenceDown = pureSequenceDown;
    ui.hint = hintNode;

    parts.push(
      ctx.h(
        'div',
        {class: 'panel', 'data-layout': 'hand'},
        ctx.h('div', {
          class: 'panel-title',
          text: ctx.spectator
            ? ctx.t('Watching the table')
            : ctx.tVar('Your hand · {n}', {n: hand.length}),
        }),
        ctx.spectator
          ? ctx.h('div', {class: 'muted', text: ctx.t('You are watching — a seat is yours from the next match.')})
          : hand.length
            ? ctx.h(
                'div',
                {class: 'hand', 'data-hand-fan': 'true', 'data-scroll-key': 'hand'},
                ...keyedHand(hand).map(({card, key}, i) => {
                  const face = ctx.cardEl(card, selected.has(key) ? 'sel' : '');
                  if (!playPhase) return face;
                  return ctx.h(
                    'button',
                    {
                      class: `tapcard${selected.has(key) ? ' sel' : ''}`,
                      'aria-label': `Toggle ${card.rank} of ${card.suit}`,
                      'data-gesture-index': i,
                      onclick: (e) => {
                        if (selected.has(key)) selected.delete(key);
                        else selected.add(key);
                        e.currentTarget.classList.toggle('sel');
                        refresh();
                      },
                    },
                    face
                  );
                })
              )
            : ctx.h('div', {
                class: 'muted',
                text: ctx.spectator ? 'Hands stay hidden from watchers.' : ctx.t('No cards — you went out!'),
              }),
        playPhase
          ? ctx.h(
              'div',
              {class: 'btn-row'},
              meldBtn,
              discardBtn,
              declareBtn
            )
          : null,
        playPhase ? hintNode : null
      )
    );
    refresh();
    return parts;
  },

  overPanels(ctx) {
    const v = ctx.v;
    const parts = [];
    const roundEnded = v.phase === 'roundOver' || v.phase === 'matchOver';
    if (roundEnded && v.roundWinnerId) {
      parts.push(
        ctx.h(
          'div',
          {class: 'banner win'},
          ctx.h('span', {
            text: ctx.tVar('{name} declared — −{bonus} this deal', {
              name: ctx.nameOf(v.roundWinnerId),
              bonus: 52,
            }),
          })
        )
      );
    } else if (roundEnded) {
      parts.push(
        ctx.h(
          'div',
          {class: 'banner'},
          ctx.h('span', {text: ctx.t('Stock exhausted — no winner this deal')})
        )
      );
    }
    if (v.phase === 'matchOver' && v.winnerIds?.length) {
      const names = v.winnerIds.map((p) => ctx.nameOf(p)).join(' & ');
      parts.push(
        ctx.h(
          'div',
          {class: 'banner win'},
          ctx.h('span', {
            text: v.winnerIds.length > 1 ? ctx.tVar('Tied for the match: {names}', {names}) : ctx.tVar('Winner: {names}', {names}),
          })
        )
      );
    }
    if (v.phase !== 'lobby') {
      parts.push(
        ctx.h(
          'div',
          {class: 'panel'},
          ctx.h('div', {
            class: 'panel-title',
            text: ctx.tVar('Deal {n} — points', {n: v.round}),
          }),
          ctx.h(
            'div',
            {},
            ...Object.keys(v.roundPoints ?? {}).map((p) =>
              ctx.h(
                'div',
                {class: 'score-row'},
                ctx.h('span', {text: ctx.nameOf(p)}),
                ctx.h('span', {
                  class: v.roundWinnerId === p ? 'good-text' : '',
                  text: v.roundWinnerId === p ? '−52 bonus' : `+${v.roundPoints[p] ?? 0} pts`,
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

const profileFor = (ctx) =>
  ((ctx.v?.options ?? ctx.lobby?.options)?.ruleset === 'pagat' ? rummyPagatGame : houseRummyGame);

export const rummyGame = {
  ...houseRummyGame,
  engine: RU,
  rules: [...rummyPagatGame.rules, ...houseRummyGame.rules],
  tips: [...rummyPagatGame.tips, ...houseRummyGame.tips],
  eventText(ev, ctx) {
    return profileFor(ctx).eventText(ev, ctx);
  },
  audioCue(ev, ctx) {
    return profileFor(ctx).audioCue(ev, ctx);
  },
  lobbyControls(ctx) {
    return profileFor(ctx).lobbyControls(ctx);
  },
  gestureAction(ctx, card, zone, index) {
    return profileFor(ctx).gestureAction(ctx, card, zone, index);
  },
  playPanels(ctx) {
    return profileFor(ctx).playPanels(ctx);
  },
  overPanels(ctx) {
    return profileFor(ctx).overPanels(ctx);
  },
};

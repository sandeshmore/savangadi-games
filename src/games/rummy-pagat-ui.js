// Pagat Indian Rummy UI. Unlike the house profile, cards stay concealed
// until a declaration; packing and Hand-Rummy are start-of-turn decisions.

import * as RU from '../rummy-pagat.js';

const cardName = (c) => (c ? `${c.rank}${c.suit}` : '—');
const handKey = (hand) => hand.map((c) => `${c.rank}|${c.suit}|${c.deck ?? 1}`).join(',');

let selected = new Set();
let selectedRound = -1;
let selectedTurn = '';
let selectedHand = '';
let ui = {};

function clearSelection() {
  selected = new Set();
}

function selectedCards(hand) {
  return [...selected].sort((a, b) => a - b).map((i) => hand[i]).filter(Boolean);
}

function remainingAfter(hand, index) {
  return hand.filter((_, i) => i !== index);
}

function canDeclare(hand, v) {
  return RU.canDeclare(hand, v.jokerCard, v.options, v.players);
}

function refresh() {
  const {hand, v} = ui;
  if (!hand || !v) return;
  const cards = selectedCards(hand);
  if (ui.discardBtn) ui.discardBtn.disabled = cards.length !== 1 || hand.length <= 1 ? '' : undefined;
  if (ui.declareBtn) {
    const index = cards.length === 1 ? hand.indexOf(cards[0]) : -1;
    const ok = index >= 0 && remainingAfter(hand, index).length === Number(v.options.handSize) &&
      canDeclare(remainingAfter(hand, index), v);
    ui.declareBtn.disabled = ok ? undefined : '';
  }
  if (ui.hint) {
    ui.hint.textContent = cards.length === 0
      ? 'Tap one card to discard, or choose Declare & discard'
      : cards.length === 1
        ? `Selected ${cardName(cards[0])}; discard it or declare with the other ${hand.length - 1} cards`
        : 'Select exactly one card';
  }
}

export const rummyPagatGame = {
  id: RU.GAME_ID,
  name: RU.GAME_NAME,
  tagline: '2–10 players · concealed hands, runs and sets',
  motif: '🂡',
  engine: RU,
  roundNoun: 'Deal',
  scoreUnit: 'points (lowest wins)',

  rules: [
    {
      h: 'Pagat Indian Rummy',
      p: 'Use two 53-card decks for up to six players and three decks for seven to ten. Runs are three or more consecutive cards in one suit, Ace low or high but never wrapping. Sets are three same-rank cards in different suits. With three decks, three identical cards form a tanala, equivalent to a straight run.',
    },
    {
      h: 'First seating and reseating',
      p: 'For the first deal, players draw cards: the highest chooses the first seat, the next highest sits to its right, and the lowest sits left of the highest and deals first. The player to the dealer’s right plays first. Later deals pass the deal to the right until everyone has dealt once; after the selected one or two complete dealing rounds, players draw cards again to reseat.',
    },
    {
      h: 'Declaration and play',
      p: 'The turned-up card fixes the wild rank; printed jokers are wild too. A wild-rank card used as itself can make a straight run. No melds are laid during play. After drawing, discard one card and declare when the remaining hand contains at least two runs, one straight (or tanala), with every card in a valid combination.',
    },
    {
      h: 'Packing and Hand-Rummy',
      p: 'At the start of your first turn you may pack for 10 points and return your hand to the stock bottom; later packing costs 40 and sets the cards aside. The last active player wins automatically if everyone else packs. On your first turn instead of drawing, a fully connected 13-card hand can declare Hand-Rummy with its special payment rates.',
    },
    {
      h: 'Scoring and variations',
      p: 'A/K/Q/J/10 count 10, 9–2 face value, and all jokers zero. Straight-run and additional-combination exclusions apply; first-turn and Hand-Rummy rates are shown in the result. Options cover 21-card hands, no double Hand-Rummy score, doubled printed-joker stakes, and aces as wild after a printed joker is turned.',
    },
    {h: 'Source', p: 'Pagat — Indian Rummy: Paplu (related Pagat rules profile).'},
  ],

  tips: [
    'Keep two runs, including a straight run or tanala, before declaring; one pure sequence is not enough.',
    'Packing is only available at the start of your turn. A first-turn pack returns your cards to the stock.',
    'A wild-rank card can be used as itself in a straight run, but printed jokers always substitute.',
  ],

  eventText(ev, ctx) {
    switch (ev.t) {
      case 'seating': return ctx.tVar('Seat draw: {dealer} deals; seats {cards}', {dealer: ctx.nameOf(ev.dealer), cards: (ev.cards ?? []).map(cardName).join(', ')});
      case 'deal': return ctx.tVar('Deal {n} — wild reference {card}', {n: ev.round, card: cardName(ev.jokerCard)});
      case 'draw': return ctx.tVar('{name} drew from the {from} pile', {name: ctx.nameOf(ev.pid), from: ev.from});
      case 'discard': return ctx.tVar('{name} discarded {card}', {name: ctx.nameOf(ev.pid), card: cardName(ev.card)});
      case 'pack': return ctx.tVar('{name} packed ({first} turn · {points} points)', {name: ctx.nameOf(ev.pid), first: ev.first ? 'first' : 'later', points: ev.points});
      case 'declare': return ctx.tVar('{name} declared Rummy{hand}', {name: ctx.nameOf(ev.pid), hand: ev.handRummy ? ' — Hand-Rummy!' : ''});
      case 'packWin': return ctx.tVar('{name} wins — all other players packed', {name: ctx.nameOf(ev.pid)});
      case 'void': return ctx.t('Stock exhausted — the deal is void');
      case 'end': return ctx.t('Match over');
      default: return ev.t;
    }
  },

  audioCue(ev) {
    switch (ev.t) {
      case 'seating': return 'deal';
      case 'deal': return 'deal';
      case 'draw': return 'draw';
      case 'discard': return 'discard';
      case 'pack': return 'discard';
      case 'declare': return 'win';
      case 'packWin': return 'win';
      case 'void': return 'end';
      case 'end': return 'end';
      default: return null;
    }
  },

  lobbyControls(ctx) {
    if (!ctx.isHost) return [];
    const opts = ctx.lobby?.options ?? ctx.v?.options ?? {};
    const ruleset = {key: 'ruleset', label: 'Rules', default: 'pagat', choices: [
      {value: 'pagat', label: 'Pagat Indian Rummy'},
      {value: 'house', label: 'House rules'},
    ]};
    return [ctx.h('div', {class: 'panel'},
      ctx.h('div', {class: 'panel-title', text: ctx.t('Table options')}),
      ...[ruleset, ...RU.OPTIONS_SCHEMA.filter((o) => o.key !== 'ruleset')].map((o) => ctx.optionRow(o.label, o.key, opts[o.key] ?? o.default, o.choices)),
      ctx.h('div', {class: 'muted small', text: ctx.t('Pagat concealed-hand rules; two decks through six players, three decks above six.')}),
    )];
  },

  gestureAction(ctx, card, _zone, index) {
    const v = ctx.v;
    const hand = ctx.spectator ? [] : (ctx.myHand ?? []);
    if (ctx.spectator || v.phase !== 'playing' || v.turnPlayerId !== ctx.me || v.turnPhase !== 'play' || !card) return null;
    if (!hand[index] || hand[index] !== card) return null;
    if (hand.length <= 1) return null;
    return {type: 'DISCARD', card, index};
  },

  playPanels(ctx) {
    const v = ctx.v;
    const hand = ctx.spectator ? [] : (ctx.myHand ?? []);
    const myTurn = v.turnPlayerId === ctx.me;
    const drawPhase = myTurn && v.turnPhase === 'draw';
    const playPhase = myTurn && v.turnPhase === 'play';
    const signature = handKey(hand);
    const turnKey = `${v.round}:${v.turnPlayerId}:${v.turnPhase ?? ''}`;
    if (v.round !== selectedRound || turnKey !== selectedTurn || signature !== selectedHand || !playPhase) {
      clearSelection();
      selectedRound = v.round;
      selectedTurn = turnKey;
      selectedHand = signature;
    }
    ui = {hand, v};

    const drawButton = (label, from, face, enabled = true) => ctx.h('button', {
      class: 'pickbtn',
      disabled: drawPhase && enabled ? undefined : '',
      onclick: () => ctx.submit({type: 'DRAW', from}),
    }, face, ctx.h('span', {class: 'muted small', text: label}));

    const packed = v.players.filter((p) => v.packed?.[p]);
    const parts = [
      ctx.h('div', {class: myTurn ? 'banner mine' : 'banner'}, ctx.h('span', {
        text: drawPhase ? ctx.t('Your turn — draw, pack, or declare Hand-Rummy')
          : playPhase ? ctx.t('Your turn — discard one card, then declare if valid')
            : ctx.tVar('Waiting for {name}…', {name: ctx.nameOf(v.turnPlayerId)}),
      })),
      ctx.h('div', {class: 'panel', 'data-table-area': 'rummy-pagat-table', 'data-scroll-key': 'table'},
        ctx.h('div', {class: 'panel-title', text: ctx.t('Wild reference and discard')}),
        ctx.h('div', {class: 'btn-row'},
          ctx.h('div', {}, ctx.h('div', {class: 'muted small', text: ctx.t('Wild reference')}), v.jokerCard ? ctx.cardEl(v.jokerCard) : null),
          ctx.h('div', {}, ctx.h('div', {class: 'muted small', text: ctx.t('Discard top')}), v.openTop ? ctx.cardEl(v.openTop) : null),
          ctx.h('div', {class: 'muted small', text: ctx.tVar('Stock · {n} left', {n: v.stockCount})}),
        ),
        drawPhase ? ctx.h('div', {class: 'btn-row'},
          drawButton(ctx.tVar('Stock · {n} left', {n: v.stockCount}), 'stock', ctx.h('span', {class: 'card back'}), v.stockCount > 0),
          v.openTop ? drawButton(ctx.t('Open pile'), 'open', ctx.cardEl(v.openTop)) : null,
          ctx.h('button', {class: 'btn ghost', onclick: () => ctx.submit({type: 'PACK'})}, ctx.t('Pack / drop')),
          Number(v.options.handSize) === 13 && !v.hasDrawn?.[ctx.me] && canDeclare(hand, v)
            ? ctx.h('button', {class: 'btn slap', onclick: () => ctx.submit({type: 'HAND_DECLARE'})}, ctx.t('Declare Hand-Rummy!'))
            : null,
        ) : null,
      ),
    ];

    if (packed.length) {
      parts.push(ctx.h('div', {class: 'panel'}, ctx.h('div', {class: 'panel-title', text: ctx.t('Packed players')}), ...packed.map((p) =>
        ctx.h('div', {class: 'score-row'}, ctx.h('span', {text: ctx.nameOf(p)}), ctx.h('span', {text: ctx.tVar('{status} · {points} pts', {status: v.packed[p], points: v.packPayments[p] ?? 0})}))
      )));
    }

    const hint = ctx.h('div', {class: 'muted small'});
    const discardBtn = ctx.h('button', {class: 'btn ghost', disabled: '', onclick: () => {
      const cards = selectedCards(hand);
      if (cards.length !== 1 || hand.length <= 1) return;
      const index = hand.indexOf(cards[0]);
      ctx.submit({type: 'DISCARD', card: cards[0], index});
      clearSelection();
    }}, ctx.t('Discard selected'));
    const declareBtn = ctx.h('button', {class: 'btn slap', disabled: '', onclick: () => {
      const cards = selectedCards(hand);
      if (cards.length !== 1) return;
      const index = hand.indexOf(cards[0]);
      if (!canDeclare(remainingAfter(hand, index), v)) return;
      ctx.submit({type: 'DECLARE', card: cards[0], index, discard: cards[0]});
      clearSelection();
    }}, ctx.t('Declare & discard'));
    ui = {hand, v, discardBtn, declareBtn, hint};

    parts.push(ctx.h('div', {class: 'panel', 'data-layout': 'hand'},
      ctx.h('div', {class: 'panel-title', text: ctx.spectator ? ctx.t('Watching the table') : ctx.tVar('Your hand · {n}', {n: hand.length})}),
      ctx.spectator
        ? ctx.h('div', {class: 'muted', text: ctx.t('Hands stay hidden from watchers.')})
        : hand.length ? ctx.h('div', {class: 'hand', 'data-hand-fan': 'true', 'data-scroll-key': 'hand'}, ...hand.map((card, index) => {
            const face = ctx.cardEl(card, selected.has(index) ? 'sel' : '');
            if (!playPhase) return face;
            return ctx.h('button', {
              class: `tapcard${selected.has(index) ? ' sel' : ''}`,
              'aria-label': `Toggle ${card.rank} of ${card.suit}`,
              'data-gesture-index': index,
              onclick: (e) => {
                if (selected.has(index)) selected.delete(index);
                else {
                  selected.clear();
                  selected.add(index);
                }
                e.currentTarget.classList.toggle('sel', selected.has(index));
                refresh();
              },
            }, face);
          })) : ctx.h('div', {class: 'muted', text: ctx.t('No cards — you packed or declared.')}),
      playPhase ? ctx.h('div', {class: 'btn-row'}, discardBtn, declareBtn) : null,
      playPhase ? hint : null,
    ));
    refresh();
    return parts;
  },

  overPanels(ctx) {
    const v = ctx.v;
    const parts = [];
    const ended = v.phase === 'roundOver' || v.phase === 'matchOver';
    if (ended) {
      parts.push(ctx.h('div', {class: `banner ${v.roundWinnerId ? 'win' : ''}`}, ctx.h('span', {
        text: v.voided ? ctx.t('Void deal — no packing payments collected')
          : v.lastDeal?.reason === 'pack' ? ctx.tVar('{name} wins — everyone else packed', {name: ctx.nameOf(v.roundWinnerId)})
            : v.roundWinnerId ? ctx.tVar('{name} declared Rummy', {name: ctx.nameOf(v.roundWinnerId)})
              : ctx.t('Deal ended'),
      })));
    }
    if (v.phase === 'matchOver' && v.winnerIds?.length) {
      parts.push(ctx.h('div', {class: 'banner win'}, ctx.h('span', {text: ctx.tVar('Match winner: {names}', {names: v.winnerIds.map((p) => ctx.nameOf(p)).join(' & ')})})));
    }
    if (ended && v.declaration) {
      parts.push(ctx.h('div', {class: 'panel'}, ctx.h('div', {class: 'panel-title', text: ctx.t('Declared hand')}), ctx.h('div', {class: 'melds'}, ...v.declaration.cards.map((c) => ctx.cardEl(c, 'small'))), ...v.declaration.combinations.map((combo) =>
        ctx.h('div', {class: 'score-row'}, ctx.h('span', {text: `${combo.kind}${combo.straight ? ' · straight' : ''}`}), ctx.h('div', {class: 'melds'}, ...combo.cards.map((c) => ctx.cardEl(c, 'small'))))
      )));
    }
    if (v.phase !== 'lobby') {
      parts.push(ctx.h('div', {class: 'panel'}, ctx.h('div', {class: 'panel-title', text: ctx.tVar('Deal {n} — payments', {n: v.round})}), ...Object.keys(v.roundPoints ?? {}).map((p) =>
        ctx.h('div', {class: 'score-row'}, ctx.h('span', {text: ctx.nameOf(p)}), ctx.h('span', {class: v.roundWinnerId === p ? 'good-text' : '', text: `${v.roundPoints[p] >= 0 ? '+' : ''}${v.roundPoints[p] ?? 0} pts`}))
      )));
    }
    return parts;
  },
};

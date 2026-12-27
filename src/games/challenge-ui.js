// Challenge render hooks. The claim is public (who, how many, what rank they
// swear); the cards themselves stay face down until a call turns them over.
// Card selection is ephemeral shell-side state, cleared on every new deal.

import * as CH from '../challenge.js';

const TWO_DECK_CARDS = 104;
const keyOf = (c) => c.id ?? `${c.rank}${c.suit}${c.deck ?? 1}`;

/** Describe the initial two-deck deal without assuming a four-seat table. */
function dealSize(ctx) {
  const n = ctx.v?.players?.length;
  if (!n) return '—';
  const base = Math.floor(TWO_DECK_CARDS / n);
  const remainder = TWO_DECK_CARDS % n;
  return remainder ? `${base}–${base + 1}` : String(base);
}
let selected = new Set();
let selectedRound = -1;
let selectionHandSignature = '';
let selectionTurnKey = '';
let claimRank = null;

/** Keep ephemeral selection local to the current player, hand, and rank. */
function syncChallengeState(ctx) {
  const v = ctx.v;
  const myTurn = v.turnPlayerId === ctx.me;
  const hand = ctx.myHand ?? [];
  const handSignature = hand.map(keyOf).join('|');
  const turnKey = `${v.round}:${v.turnPlayerId}:${ctx.me}:${ctx.isHost ? 'host' : 'client'}:${v.currentRank}`;
  const turnChanged = turnKey !== selectionTurnKey;
  if (
    v.round !== selectedRound ||
    handSignature !== selectionHandSignature ||
    turnChanged ||
    !myTurn ||
    v.phase !== 'playing'
  ) {
    selectedRound = v.round;
    selectionHandSignature = handSignature;
    selectionTurnKey = turnKey;
    selected = new Set();
    // Never carry the previous player's claim choice into this turn.
    if (turnChanged || !myTurn || v.phase !== 'playing') claimRank = null;
  }
  if (claimRank == null) claimRank = v.currentRank;
  return {myTurn, hand};
}

export const challengeGame = {
  id: CH.GAME_ID,
  name: CH.GAME_NAME,
  tagline: '2+ players · two decks, bluff well',
  motif: '♣',
  engine: CH,

  roundNoun: 'Deal',
  scoreUnit: 'deals won',

  rules: [
    {
      h: 'The goal',
      p: 'Two decks are dealt as evenly as possible among 2–6 players. On your turn lay one or more cards face down and announce them as the current rank — truthfully or not. The first player to empty their hand wins the deal.',
    },
    {
      h: 'Your turn',
      p: 'Pick any cards from your hand and lay them claiming the rank on the table, or pass. The rank steps up one after every play or pass, Ace through King and back.',
    },
    {
      h: 'Calling a bluff',
      p: 'The player after a claim may add cards, pass, or call “Challenge!”. Passing closes that claim; a new claim must be laid before another challenge. The claim is turned over: a caught bluffer picks up the whole pile, and an honest claim makes the caller pick it up instead.',
    },
    {
      h: 'Counting',
      p: 'Two decks mean eight copies of every rank. Track what has been claimed and exposed — a claim of five more Kings when six are already visible is an open invitation to be called.',
    },
    {
      h: 'Source',
      p: 'Mechanics after GameYantra’s Challenge page: a two-deck take on the classic bluffing game known as Cheat or I Doubt It.',
    },
  ],

  tips: [
    'Mix truthful plays with modest bluffs — a player who only ever lies gets called every time.',
    'Watch opponents with very small hands: one or two cards left is when a bluff is most likely and most dangerous.',
    'A failed challenge refills your hand with the whole pile, so choose the moment well, not the urge.',
    'When you call, count first: eight copies per rank across two decks, minus what you have seen.',
  ],

  eventText(ev, ctx) {
    switch (ev.t) {
      case 'deal':
        return ctx.tVar('Deal {n} — {each} cards each', {n: ev.round, each: dealSize(ctx)});
      case 'play':
        return ctx.tVar('{name} laid {count} claiming {rank}', {
          name: ctx.nameOf(ev.pid),
          count: ev.count,
          rank: ev.rank,
        });
      case 'pass':
        return ctx.tVar('{name} passed', {name: ctx.nameOf(ev.pid)});
      case 'challenge':
        return ev.honest
          ? ctx.tVar('{challenger} called wrong — {pid} was honest; {challenger} picks up {count}', {
              challenger: ctx.nameOf(ev.taker),
              pid: ctx.nameOf(ev.pid),
              count: ev.count,
            })
          : ctx.tVar('{challenger} caught {pid} bluffing — {pid} picks up {count}', {
              challenger: ctx.nameOf(ev.taker),
              pid: ctx.nameOf(ev.pid),
              count: ev.count,
            });
      case 'out':
        return ctx.tVar('{name} emptied their hand and takes the deal', {name: ctx.nameOf(ev.pid)});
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
      case 'challenge': return 'challenge';
      case 'out': return 'win';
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
        ...CH.OPTIONS_SCHEMA.map((o) =>
          ctx.optionRow(o.label, o.key, opts[o.key] ?? o.default, o.choices)
        )
      ),
      ctx.h('div', {
        class: 'muted small',
        text: ctx.t('Two decks are dealt as evenly as possible: lay cards face down and claim a rank of your choice.'),
      }),
    ];
  },

  /** Lay the current selection, or one card when the dragged card is unselected. */
  gestureAction(ctx, card, _zone, index) {
    const v = ctx.v;
    const {hand} = syncChallengeState(ctx);
    if (
      ctx.spectator ||
      v.phase !== 'playing' ||
      v.turnPlayerId !== ctx.me ||
      !card ||
      hand[index] !== card
    ) {
      return null;
    }
    const selectedCards = hand.filter((c) => selected.has(keyOf(c)));
    const cards = selectedCards.length && selected.has(keyOf(card)) ? selectedCards : [card];
    return {type: 'PLAY', cards: cards.map((c) => ({...c})), rank: claimRank ?? v.currentRank};
  },

  playPanels(ctx) {
    const v = ctx.v;
    const {myTurn, hand} = syncChallengeState(ctx);
    const canChallenge = myTurn && v.lastPlay && v.lastPlay.pid !== ctx.me;
    const selCards = hand.filter((c) => selected.has(keyOf(c)));
    // The claim rank is the player's choice; the current rank is only default.
    const hintText = () =>
      ctx.tVar('You claim every card you lay as {rank} — face down, bluff allowed.', {rank: claimRank});
    // The lay button's label tracks the selection without a full re-render.
    const layText = () =>
      selected.size
        ? ctx.tVar('Lay {n} card(s) · claim {rank}', {n: selected.size, rank: claimRank})
        : ctx.t('Lay cards');
    const layNode = ctx.h('span', {text: layText()});
    const hintNode = ctx.h('div', {class: 'muted small', text: hintText()});
    const refreshLay = () => {
      layNode.textContent = layText();
    };

    const parts = [
      ctx.h(
        'div',
        {class: myTurn ? 'banner mine' : 'banner'},
        myTurn
          ? ctx.h('span', {text: ctx.t('Your turn — lay cards, pass, or call a bluff')})
          : ctx.h('span', {text: ctx.tVar('Waiting for {name}…', {name: ctx.nameOf(v.turnPlayerId)})})
      ),
      ctx.h(
        'div',
        {class: 'panel', 'data-table-area': 'challenge', 'data-scroll-key': 'table'},
        ctx.h('div', {class: 'panel-title', text: ctx.t('The pile')}),
        ctx.h('div', {
          class: 'muted',
          text: ctx.tVar('{n} cards face down in the middle', {n: v.pileCount}),
        }),
        v.lastPlay
          ? ctx.h('div', {
              class: 'muted small',
              text: ctx.tVar('{name} laid {count} claiming {rank}', {
                name: ctx.nameOf(v.lastPlay.pid),
                count: v.lastPlay.count,
                rank: v.lastPlay.rank,
              }),
            })
          : ctx.h('div', {class: 'muted small', text: ctx.t('No claim on the pile yet')}),
        v.lastChallenge
          ? ctx.h('div', {
              class: `muted small ${v.lastChallenge.honest ? '' : 'good-text'}`,
              text: v.lastChallenge.honest
                ? ctx.tVar('Called wrong: {challenger} picks up {count}', {
                    challenger: ctx.nameOf(v.lastChallenge.taker),
                    count: v.lastChallenge.count,
                  })
                : ctx.tVar('Bluff caught: {pid} picks up {count}', {
                    pid: ctx.nameOf(v.lastChallenge.pid),
                    count: v.lastChallenge.count,
                  }),
            })
          : null,
        ctx.h(
          'div',
          {class: 'rank-row'},
          ctx.h('span', {class: 'muted small', text: ctx.t('Rank to play')}),
          ctx.h('span', {class: 'rank-chip', text: v.currentRank})
        )
      ),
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
          ? ctx.h('div', {
              class: 'muted small',
              text: ctx.t('You are watching — a seat is yours from the next match.'),
            })
          : null,
        hand.length
          ? ctx.h(
              'div',
              {class: 'hand', 'data-hand-fan': 'true', 'data-scroll-key': 'hand'},
              ...hand.map((c, i) => {
                const face = ctx.cardEl(c, selected.has(keyOf(c)) ? 'sel' : '');
                if (!myTurn) return face;
                // Direct DOM class swap keeps multi-select instant, the same
                // trick gulamchor-ui uses; the submit re-renders after.
                return ctx.h(
                  'button',
                  {
                    class: `tapcard${selected.has(keyOf(c)) ? ' sel' : ''}`,
                    'aria-label': `Toggle ${c.rank} of ${c.suit}`,
                    'data-gesture-index': i,
                    onclick: (e) => {
                      const k = keyOf(c);
                      if (selected.has(k)) selected.delete(k);
                      else selected.add(k);
                      e.currentTarget.classList.toggle('sel');
                      refreshLay();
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
        myTurn
          ? ctx.h(
              'div',
              {class: 'rank-pick', role: 'group', 'aria-label': ctx.t('Claim as')},
              ...CH.RANKS.map((r) =>
                ctx.h('button', {
                  class: `rank-chip${r === claimRank ? ' sel' : ''}`,
                  text: r,
                  'aria-label': ctx.tVar('Claim as {rank}', {rank: r}),
                  onclick: (e) => {
                    claimRank = r;
                    for (const b of e.currentTarget.parentElement.children)
                      b.classList.toggle('sel', b === e.currentTarget);
                    refreshLay();
                    hintNode.textContent = hintText();
                  },
                })
              )
            )
          : null,
        myTurn
          ? ctx.h(
              'div',
              {class: 'btn-row'},
              ctx.h(
                'button',
                {
                  class: 'btn',
                  onclick: () => {
                    // Read the selection live: taps update the DOM and the set
                    // without re-rendering, so the render-time closure is stale.
                    const cards = hand.filter((c) => selected.has(keyOf(c)));
                    if (!cards.length) return;
                    ctx.submit({type: 'PLAY', cards, rank: claimRank});
                    selected = new Set();
                    refreshLay();
                  },
                },
                layNode
              ),
              ctx.h(
                'button',
                {class: 'btn ghost', onclick: () => ctx.submit({type: 'PASS'})},
                ctx.t('Pass')
              ),
              canChallenge
                ? ctx.h(
                    'button',
                    {class: 'btn slap', onclick: () => ctx.submit({type: 'CHALLENGE'})},
                    ctx.t('Challenge!')
                  )
                : null
            )
          : null,
        // the claim is the whole point of a face-down lay: say it where the
        // cards get committed, not only in the pile panel above
        myTurn ? hintNode : null
      ),
    ];
    return parts;
  },

  overPanels(ctx) {
    const v = ctx.v;
    const parts = [];
    if (v.phase === 'roundOver' && v.lastDeal) {
      parts.push(
        ctx.h(
          'div',
          {class: 'banner win'},
          ctx.h('span', {
            text: ctx.tVar('{name} emptied their hand and takes the deal', {
              name: ctx.nameOf(v.lastDeal.winnerPid),
            }),
          })
        )
      );
    }
    if (v.phase === 'matchOver') {
      parts.push(
        ctx.h(
          'div',
          {class: 'banner win'},
          ctx.h('span', {
            text: v.winnerId
              ? ctx.tVar('{name} won the match', {name: ctx.nameOf(v.winnerId)})
              : ctx.t('Match tied'),
          })
        )
      );
    }
    return parts;
  },
};
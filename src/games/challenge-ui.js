// Challenge render hooks. The claim is public (who, how many, what rank they
// swear); the cards themselves stay face down until a call turns them over.
// Card selection is ephemeral shell-side state, cleared on every new deal.

import * as CH from '../challenge.js';

const BASE_DECK_CARDS = 52;
const keyOf = (c) => c.id ?? `${c.rank}${c.suit}${c.deck ?? 1}`;

/** Describe the initial two-deck deal without assuming a four-seat table. */
function dealSize(ctx) {
  const n = ctx.v?.players?.length;
  if (!n) return '—';
  const cards = BASE_DECK_CARDS * Number(ctx.v?.options?.decks ?? 2);
  const base = Math.floor(cards / n);
  const remainder = cards % n;
  return remainder ? `${base}–${base + 1}` : String(base);
}
let selected = new Set();
let selectedRound = -1;
let selectionHandSignature = '';
let selectionTurnKey = '';
let claimRank = null;
let claimCount = 1;

/** Keep ephemeral selection local to the current player, hand, and rank. */
function syncChallengeState(ctx) {
  const v = ctx.v;
  const myTurn = v.turnPlayerId === ctx.me;
  const hand = ctx.myHand ?? [];
  const handSignature = hand.map(keyOf).join('|');
  const turnKey = `${v.round}:${v.turnPlayerId}:${ctx.me}:${ctx.isHost ? 'host' : 'client'}:${v.currentRank}:${v.pendingFinal ? 'final' : ''}`;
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
    claimCount = 1;
    // Never carry the previous player's claim choice into this turn.
    if (turnChanged || !myTurn || v.phase !== 'playing') claimRank = null;
  }
  if (claimRank == null) claimRank = v.currentRank;
  claimCount = Math.max(1, Math.min(claimCount, Math.max(1, hand.length)));
  return {myTurn, hand};
}

export const challengeGame = {
  id: CH.GAME_ID,
  name: CH.GAME_NAME,
  tagline: '2–10 players · Pagat Cheat or GameYantra house',
  motif: '♣',
  engine: CH,

  roundNoun: 'Deal',
  scoreUnit: 'deals won',

  rules: [
    {
      h: 'Pagat Cheat profile',
      p: 'One standard 52-card pack is dealt to 2–10 players. A random player starts, then play continues clockwise. Lay one or more cards face down claiming the next rank: Aces, Twos, … Kings, then Aces. Any player may challenge a claim. If it was honest, the challenger takes the pile; if it was a bluff, the claimant takes it. Play then continues with the player to the left of the challenged player and the next rank. The first player to empty their hand and survive a challenge of the final play wins; a caught final bluff takes the pile and play continues.',
    },
    {
      h: 'GameYantra house goal',
      p: 'Two decks are dealt as evenly as possible among 2–6 players. Lay cards face down and claim the current rank, or choose another rank under the house option. Emptying your hand makes a final claim: the next player must challenge it or accept it before the claimant wins.',
    },
    {
      h: 'Your turn',
      p: 'Pick any cards from your hand and lay them claiming the rank on the table, or pass. The rank steps up one after every turn, including a challenge, Ace through King and back. “Current rank only” removes the house rank picker.',
    },
    {
      h: 'Calling a bluff',
      p: 'In the Pagat profile any player may challenge an open claim, including out of turn. After a call, play continues with the player to the left of the claimant and the next rank. The house profile instead lets the next player act and advances the rank on a challenge.',
    },
    {
      h: 'Counting',
      p: 'Two decks mean eight copies of every rank. Track what has been claimed and exposed — a claim of five more Kings when six are already visible is an open invitation to be called.',
    },
    {
      h: 'Source and variations',
      p: 'Pagat Cheat rules, with optional multi-pack deals, downward ranks, above-or-below claims, same-rank claims, and underclaiming. GameYantra’s two-deck house profile remains available explicitly.',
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
        return ctx.tVar('{name} survived the final claim and takes the deal', {name: ctx.nameOf(ev.pid)});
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
        text: ctx.t('Pagat uses one pack and any-player challenges. Packs, rank sequence, claim mode, and underclaiming are explicit options.'),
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
      v.pendingFinal ||
      !card ||
      hand[index] !== card
    ) {
      return null;
    }
    const selectedCards = hand.filter((c) => selected.has(keyOf(c)));
    const cards = selectedCards.length && selected.has(keyOf(card)) ? selectedCards : [card];
    const allowed = CH.claimRanks(v.options, v.currentRank, v.lastClaimedRank);
    const rank = allowed.includes(claimRank) ? claimRank : allowed[0];
    return {
      type: 'PLAY',
      cards: cards.map((c) => ({...c})),
      rank,
      ...(v.options?.underclaim === 'yes' ? {claimedCount: Math.min(claimCount, cards.length)} : {}),
    };
  },

  playPanels(ctx) {
    const v = ctx.v;
    const {myTurn, hand} = syncChallengeState(ctx);
    const finalPending = Boolean(v.pendingFinal);
    const finalCanAct = finalPending && v.options?.ruleset === 'pagat' &&
      v.pendingFinal?.remaining?.includes(ctx.me) && v.lastPlay?.pid !== ctx.me;
    const canChallenge = (myTurn || finalCanAct) && v.lastPlay && v.lastPlay.pid !== ctx.me;
    const outOfTurnChallenge = !myTurn && !ctx.spectator && v.options?.ruleset === 'pagat' &&
      v.lastPlay && v.lastPlay.pid !== ctx.me && (!finalPending || finalCanAct);
    const selCards = hand.filter((c) => selected.has(keyOf(c)));
    // The claim rank is the player's choice under the house option.
    const hintText = () =>
      finalPending
        ? ctx.t('Final claim — challenge it or accept it')
        : ctx.tVar('You claim every card you lay as {rank} — face down, bluff allowed.', {rank: claimRank});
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
          ? ctx.h('span', {
              text: finalPending
                ? ctx.t('Final claim — challenge it or accept it')
                : ctx.t('Your turn — lay cards, pass, or call a bluff'),
            })
          : finalCanAct
            ? ctx.h('span', {text: ctx.t('Final claim — challenge it or accept it')})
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
                if (!myTurn || finalPending) return face;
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
        myTurn && !finalPending && v.options?.claimRank !== 'current'
          ? ctx.h(
              'div',
              {class: 'rank-pick', role: 'group', 'aria-label': ctx.t('Claim as')},
              ...CH.claimRanks(v.options, v.currentRank, v.lastClaimedRank).map((r) =>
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
        myTurn && !finalPending && v.options?.underclaim === 'yes'
          ? ctx.h('label', {class: 'muted small'},
              ctx.t('Claimed count'),
              ctx.h('select', {
                value: String(claimCount),
                onchange: (e) => { claimCount = Number(e.target.value); refreshLay(); },
              }, ...hand.map((_, i) => ctx.h('option', {value: String(i + 1), text: String(i + 1)})))
            )
          : null,
        outOfTurnChallenge
          ? ctx.h('button', {class: 'btn slap', onclick: () => ctx.submit({type: 'CHALLENGE'})}, ctx.t('Challenge!'))
          : null,
        finalCanAct && !myTurn
          ? ctx.h('button', {class: 'btn ghost', onclick: () => ctx.submit({type: 'PASS'})}, ctx.t('Accept final claim'))
          : null,
        myTurn
          ? ctx.h(
              'div',
              {class: 'btn-row'},
              !finalPending
                ? ctx.h(
                    'button',
                    {
                      class: 'btn',
                      onclick: () => {
                        // Read the selection live: taps update the DOM and the set
                        // without re-rendering, so the render-time closure is stale.
                        const cards = hand.filter((c) => selected.has(keyOf(c)));
                        if (!cards.length) return;
                        const allowed = CH.claimRanks(v.options, v.currentRank, v.lastClaimedRank);
                        const rank = allowed.includes(claimRank) ? claimRank : allowed[0];
                        ctx.submit({
                          type: 'PLAY',
                          cards,
                          rank,
                          ...(v.options?.underclaim === 'yes' ? {claimedCount: Math.min(claimCount, cards.length)} : {}),
                        });
                        selected = new Set();
                        refreshLay();
                      },
                    },
                    layNode
                  )
                : null,
              ctx.h(
                'button',
                {class: 'btn ghost', onclick: () => ctx.submit({type: 'PASS'})},
                finalPending ? ctx.t('Accept final claim') : ctx.t('Pass')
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
            text: ctx.tVar('{name} survived the final claim and takes the deal', {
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
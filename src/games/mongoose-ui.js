// Mungus (Mongoose) table UI. The flipped card is public the moment your turn
// starts — the whole game is choosing its home, so the UI shows every legal
// home as a tap target and marks the self-dump with the Mongoose warning.

import * as MG from '../mongoose.js';

const cardName = (c) => (c ? `${c.rank}${c.suit}` : '—');

export const mongooseGame = {
  id: MG.GAME_ID,
  name: MG.GAME_NAME,
  tagline: '2+ players · flip, place, or pay',
  motif: '★',
  engine: MG,

  roundNoun: 'Deal',
  scoreUnit: 'deals won',

  rules: [
    {
      h: 'The goal',
      p: 'Work through your closed pile. On your turn its top card flips face up and you find it a home: the centre stack, an opponent’s open pile, or — if nothing else fits — your own pile.',
    },
    {
      h: 'Where cards may go',
      p: 'The centre stack is empty at the deal and then takes any card of the same suit or rank as its top. An opponent’s open pile takes any card when empty, and afterwards only one rank above or below their top card. Ace sits beside two, King beside Queen.',
    },
    {
      h: 'The Mongoose penalty',
      p: 'Dumping a card on your own pile is always allowed — but if a legal play existed and you dump anyway, the table shouts Mongoose and every opponent with cards left feeds you one from their closed pile. Under the literal first-to-empty rule, a donation can empty an opponent and win the deal.',
    },
    {
      h: 'Winning the deal',
      p: 'The first player to empty their closed pile wins the deal. The currently flipped card is public to the table; the rest of each closed pile stays hidden. Whoever is left holding the most cards when it ends wears the Mongoose crown — the flavour of the table, not the score.',
    },
    {
      h: 'Source',
      p: 'Mechanics after GameYantra’s Mongoose page: flip your pile, build shared stacks, use opponents’ piles, avoid the Mongoose penalty. The centre-stack extension (same suit or rank) is our formalization.',
    },
  ],

  tips: [
    'Dumping is not always bad: shed a card when the pile is safe, but count first — a hidden penalty card stings later.',
    'Keep two of a rank in mind: an opponent holding a 7 can always answer your 6 or 8, so lead with cards they cannot follow.',
    'The centre stack grows predictable — same suit or rank — while opponent piles chase ranks. Plan two homes ahead.',
    'When your pile runs low, every dump decision decides the deal: a Mongoose catch at four cards left can hand you the loss.',
  ],

  eventText(ev, ctx) {
    switch (ev.t) {
      case 'deal':
        return ctx.tVar('Deal {n} — cards are out', {n: ev.round});
      case 'play':
        if (ev.target === 'center') {
          return ctx.tVar('{name} played {card} to the centre', {
            name: ctx.nameOf(ev.pid),
            card: cardName(ev.card),
          });
        }
        if (ev.target === 'self') {
          return ctx.tVar('{name} dumped {card} on their own pile', {
            name: ctx.nameOf(ev.pid),
            card: cardName(ev.card),
          });
        }
        return ctx.tVar('{name} played {card} onto {pid}’s pile', {
          name: ctx.nameOf(ev.pid),
          card: cardName(ev.card),
          pid: ctx.nameOf(ev.target),
        });
      case 'mongoose':
        return ctx.tVar('{name} missed a play — Mongoose! takes {fed} card(s)', {
          name: ctx.nameOf(ev.pid),
          fed: ev.fed,
        });
      case 'out':
        return ctx.tVar('{name} went out — {mongoose} is the Mongoose', {
          name: ctx.nameOf(ev.pid),
          mongoose: ctx.nameOf(ev.mongoosePid),
        });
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
      case 'mongoose': return 'error';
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
        ...MG.OPTIONS_SCHEMA.map((o) =>
          ctx.optionRow(o.label, o.key, opts[o.key] ?? o.default, o.choices)
        )
      ),
      ctx.h('div', {
        class: 'muted small',
        text: ctx.t('Flip your pile, place the card on the centre or an opponent’s pile, and never miss a play.'),
      }),
    ];
  },

  /** Return a legal Mongoose destination for a table drop. */
  gestureAction(ctx, card, zone) {
    const v = ctx.v;
    if (ctx.spectator || v.phase !== 'playing' || v.turnPlayerId !== ctx.me || !card || !zone) {
      return null;
    }
    if (zone === 'center') {
      return MG.canCenter(v.centerTop, card) ? {type: 'PLAY', target: 'center'} : null;
    }
    if (zone === 'self' || zone === ctx.me) return {type: 'PLAY', target: 'self'};
    if (
      !v.players.includes(zone) ||
      zone === ctx.me ||
      (v.closedCounts[zone] ?? 0) <= 0 ||
      !MG.canOpposite(v.openTops[zone], card)
    ) {
      return null;
    }
    return {type: 'PLAY', target: zone};
  },

  playPanels(ctx) {
    const v = ctx.v;
    const myTurn = v.turnPlayerId === ctx.me;
    const card = myTurn ? v.flipped : null;
    const centerOk = card ? MG.canCenter(v.centerTop, card) : false;
    let dumpArmed = false;
    const opponentOk = card && v.players.some(
      (p) => p !== ctx.me && (v.closedCounts[p] ?? 0) > 0 && MG.canOpposite(v.openTops[p], card)
    );
    const dumpPenalty = Boolean(card && (centerOk || opponentOk));

    const targetBtn = (label, ok, action, extra = '') =>
      ctx.h(
        'button',
        {
          class: `btn${ok ? '' : ' ghost'}${extra ? ` ${extra}` : ''}`,
          disabled: ok ? undefined : '',
          onclick: () => ctx.submit(action),
        },
        label
      );

    const parts = [
      ctx.h(
        'div',
        {class: myTurn ? 'banner mine' : 'banner'},
        ctx.h('span', {
          text: myTurn
            ? ctx.t('Your turn — the flipped card needs a home')
            : ctx.tVar('Waiting for {name}…', {name: ctx.nameOf(v.turnPlayerId)}),
        }),
        // the pile is closed to its owner, so an idle screen says nothing by
        // itself: keep the turn loop in view at all times
        ctx.h('span', {
          class: 'muted small',
          text: ctx.t(
            'Flip your pile, place the card on the centre or an opponent’s pile, and never miss a play.'
          ),
        })
      ),
      card
        ? ctx.h(
            'div',
            {class: 'panel', 'data-layout': 'actions'},
            ctx.h('div', {class: 'panel-title', text: ctx.t('The flip')}),
            ctx.h('div', {class: 'hand', 'data-gesture-source': 'flipped'}, ctx.cardEl(card)),
            ctx.h(
              'div',
              {class: 'btn-row'},
              targetBtn(ctx.t('To the centre'), centerOk, {type: 'PLAY', target: 'center'}),
              ...v.players
                .filter((p) => p !== ctx.me)
                .map((p) => {
                  const top = v.openTops[p];
                  // Engine only targets opponents still holding closed cards;
                  // an empty-pile seat is not a legal home.
                  const ok = card && (v.closedCounts[p] ?? 0) > 0 ? MG.canOpposite(top, card) : false;
                  return targetBtn(
                    top
                      ? ctx.tVar('Onto {name} ({card})', {name: ctx.nameOf(p), card: cardName(top)})
                      : ctx.tVar('Onto {name} (empty)', {name: ctx.nameOf(p)}),
                    ok,
                    {type: 'PLAY', target: p}
                  );
                }),
              ctx.h(
                'button',
                {
                  class: `btn${dumpPenalty ? ' slap' : ''}`,
                  onclick: (event) => {
                    if (dumpPenalty && !dumpArmed) {
                      dumpArmed = true;
                      event.currentTarget.textContent = ctx.t('Tap again to accept the Mongoose penalty');
                      return;
                    }
                    ctx.submit({type: 'PLAY', target: 'self'});
                  },
                },
                dumpPenalty ? ctx.t('Dump on your pile — Mongoose penalty') : ctx.t('Dump on your pile')
              )
            ),
            dumpPenalty
              ? ctx.h('div', {
                  class: 'muted small',
                  text: ctx.t('A legal play exists — dumping now earns the Mongoose penalty.'),
                })
              : null
          )
        : null,
      ctx.h(
        'div',
        {class: 'panel', 'data-table-area': 'mongoose-center', 'data-drop-zone': 'center', 'data-scroll-key': 'table'},
        ctx.h('div', {class: 'panel-title', text: ctx.t('The centre')}),
        v.centerTop
          ? ctx.h('div', {class: 'hand'}, ctx.cardEl(v.centerTop))
          : ctx.h('div', {class: 'muted small', text: ctx.t('Empty — any card starts it')}),
        ctx.h('div', {
          class: 'muted small',
          text: ctx.tVar('{n} card(s) in the centre', {n: v.centerCount}),
        })
      ),
      ctx.h(
        'div',
        {class: 'panel', 'data-table-area': 'mongoose-piles', 'data-scroll-key': 'table'},
        ctx.h('div', {class: 'panel-title', text: ctx.t('Piles')}),
        ...v.players.map((p) =>
          ctx.h(
            'div',
            {class: 'score-row', 'data-drop-zone': p === ctx.me ? 'self' : p},
            ctx.h('span', {text: ctx.nameOf(p)}),
            v.openTops[p] ? ctx.cardEl(v.openTops[p], 'small') : ctx.h('span', {class: 'muted small', text: ctx.t('—')}),
            ctx.h('span', {
              class: p === v.turnPlayerId ? 'good-text' : 'muted small',
              text: ctx.tVar('{open} down · {closed} in pile', {
                open: v.openCounts[p],
                closed: v.closedCounts[p],
              }),
            })
          )
        )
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
            text: ctx.tVar('{name} went out — {mongoose} is the Mongoose', {
              name: ctx.nameOf(v.lastDeal.winnerPid),
              mongoose: ctx.nameOf(v.lastDeal.mongoosePid),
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
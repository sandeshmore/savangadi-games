// Mendhicoat render hooks. Shell supplies ctx {h, cardEl, nameOf, t, tVar,
// optionRow, v, myHand, lobby, me, isHost, submit}; rules prose and event copy
// are source strings translated by the shell's i18n layer.

import * as MENDI from '../mendikot.js';

const TEAM_LETTER = ['A', 'B'];

function teamPids(v, team) {
  return v.players.filter((_, i) => i % 2 === team);
}

function teamLabel(ctx, team) {
  const names = teamPids(ctx.v, team).map((p) => ctx.nameOf(p)).join(' + ');
  return names || `Team ${TEAM_LETTER[team]}`;
}

export const mendikotGame = {
  id: MENDI.GAME_ID,
  name: MENDI.GAME_NAME,
  tagline: '4 players · partnership',
  motif: '♦',
  engine: MENDI,

  roundNoun: 'Deal',
  scoreUnit: 'deals won',

  rules: [
    {
      h: 'The goal',
      p: 'Four players, two teams — you and the seat opposite you are partners. Thirteen cards each. The team that captures the tens wins the deal: three or four of them, or both pairs when one team takes seven or more tricks.',
    },
    {
      h: 'The play',
      p: 'The dealer’s left-hand neighbour leads any card. Everyone must follow the led suit if they can; only when nothing fits may you play anything — and under cut trump that slack card decides trump for the whole deal.',
    },
    {
      h: 'Winning a trick',
      p: 'A trick without trumps goes to the highest card of the led suit. Any trump in the trick beats them all. The trick winner gathers the cards and leads next.',
    },
    {
      h: 'Trump (hukum)',
      p: 'Two methods are built in. Cut: play on, and the first card played when a suit cannot be followed becomes trump. Drawn: one card is shown before the deal and its suit is trump for the deal.',
    },
    {
      h: 'Scoring',
      p: 'Three or four tens wins the deal for your team; two-and-two goes to the team with seven or more tricks. All four tens is a mendikot, and all thirteen tricks a whitewash — both are worth the teasing. The winning dealer keeps the deal; a losing dealer repeats, unless the loss was a whitewash, which passes it to the partner.',
    },
    {
      h: 'Source',
      p: 'Rules after Pagat (John McLeod), “Mendikot” — the Maharashtra and Gujarat household game also known as Mindi Coat or Dehla Pakad.',
    },
  ],

  tips: [
    'Count the tens out loud in your head. Four tens decide deals; knowing which three are already in a pile tells you whether to chase or to shut down.',
    'Slack early, slack cheap. Under cut trump the first discard decides the suit everyone must then fear — give it a card you never want to win with.',
    'Partners sit opposite, so watch the seat across from you: their passes and their slacks are the only map you have of that hand.',
  ],

  eventText(ev, ctx) {
    switch (ev.t) {
      case 'deal':
        return ctx.tVar('Deal {n} — thirteen cards each', {n: ev.round});
      case 'play':
        return ctx.tVar('{name} played {card}', {name: ctx.nameOf(ev.pid), card: `${ev.card.rank}${ev.card.suit}`});
      case 'trump':
        return ctx.tVar('{name} cut the trump: {suit}', {name: ctx.nameOf(ev.pid), suit: ev.suit});
      case 'trick':
        return ctx.tVar('{name} took the trick', {name: ctx.nameOf(ev.pid)});
      case 'dealEnd':
        return ev.winnerTeam < 0
          ? ctx.t('Deal tied — no points')
          : ctx.tVar('{team} took the deal — {tens} tens', {
              team: teamLabel(ctx, ev.winnerTeam),
              tens: ev.tens[ev.winnerTeam],
            });
      case 'end':
        return ev.winnerTeam < 0
          ? ctx.t('Match tied')
          : ctx.tVar('{team} won the match', {team: teamLabel(ctx, ev.winnerTeam)});
      default:
        return ev.t;
    }
  },

  /** Map public events to local audio cues. */
  audioCue(ev) {
    switch (ev.t) {
      case 'deal': return 'deal';
      case 'play': return 'play';
      case 'trump': return 'trump';
      case 'trick': return 'trick';
      case 'dealEnd': return 'win';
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
        ...MENDI.OPTIONS_SCHEMA.map((o) =>
          ctx.optionRow(o.label, o.key, opts[o.key] ?? o.default, o.choices)
        )
      ),
      ctx.h('div', {
        class: 'muted small',
        text: ctx.t('Four players, two teams: you and the seat opposite are partners.'),
      }),
    ];
  },

  /** Return a legal trick play for an upward hand gesture. */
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
    const legal = MENDI.legalCards(hand, v.leadSuit);
    const playable = legal.some((c) => c.rank === card.rank && c.suit === card.suit);
    return playable ? {type: 'PLAY', card: hand[index]} : null;
  },

  playPanels(ctx) {
    const v = ctx.v;
    const myTurn = v.turnPlayerId === ctx.me;
    const legal = new Set(
      MENDI.legalCards(ctx.myHand, v.leadSuit).map((c) => `${c.rank}${c.suit}`)
    );
    const parts = [
      ctx.h(
        'div',
        {class: myTurn ? 'banner mine' : 'banner'},
        myTurn
          ? ctx.h('span', {text: ctx.t('Your turn — play a card')})
          : ctx.h('span', {text: ctx.tVar('Waiting for {name}…', {name: ctx.nameOf(v.turnPlayerId)})})
      ),
      ctx.h(
        'div',
        {class: 'panel', 'data-table-area': 'mendikot', 'data-scroll-key': 'table'},
        ctx.h('div', {class: 'panel-title', text: ctx.t('The trick')}),
        ctx.h(
          'div',
          {class: 'trick-row'},
          ...v.players.map((pid) => {
            const played = v.trick.find((p) => p.pid === pid);
            return ctx.h(
              'div',
              {class: 'trick-slot'},
              ctx.h('div', {class: 'muted small', text: ctx.nameOf(pid)}),
              played ? ctx.cardEl(played.card) : ctx.h('div', {class: 'card back'})
            );
          })
        ),
        ctx.h('div', {
          class: 'muted small',
          text: v.trump
            ? ctx.tVar('Trump: {suit}', {suit: v.trump})
            : ctx.t('Trump not yet cut — the first slack card decides it'),
        })
      ),
      ctx.h(
        'div',
        {class: 'panel', 'data-layout': 'info'},
        ctx.h('div', {class: 'panel-title', text: ctx.t('Teams')}),
        ...[0, 1].map((team) =>
          ctx.h(
            'div',
            {class: 'score-row'},
            ctx.h('span', {text: teamLabel(ctx, team)}),
            ctx.h('span', {
              text: ctx.tVar('{tens} tens · {tricks} tricks', {
                tens: v.tens[team],
                tricks: v.tricksWon[team],
              }),
            })
          )
        )
      ),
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
              text: ctx.t('You are watching — a seat is yours from the next match.'),
            })
          : null,
        ctx.myHand.length
          ? ctx.h(
              'div',
              {class: 'hand', 'data-hand-fan': 'true', 'data-scroll-key': 'hand'},
              ...ctx.myHand.map((c, i) => {
                const face = ctx.cardEl(c, myTurn && legal.has(`${c.rank}${c.suit}`) ? 'play' : '');
                if (!(myTurn && legal.has(`${c.rank}${c.suit}`))) return face;
                return ctx.h(
                  'button',
                  {
                    class: 'pickbtn',
                    title: ctx.t('Play this card'),
                    'data-gesture-index': i,
                    onclick: () => ctx.submit({type: 'PLAY', card: c}),
                  },
                  face
                );
              })
            )
          : ctx.h('div', {
              class: 'muted',
              text: ctx.spectator ? 'Hands stay hidden from watchers.' : ctx.t('No cards — the deal is running'),
            })
      ),
    ];
    return parts;
  },

  overPanels(ctx) {
    const v = ctx.v;
    const parts = [];
    if (v.phase === 'roundOver' && v.lastDeal) {
      const d = v.lastDeal;
      if (d.winnerTeam < 0) {
        parts.push(
          ctx.h('div', {class: 'banner'}, ctx.h('span', {text: ctx.t('Deal tied — no points')}))
        );
      } else {
        const flavor = d.whitewash
          ? ctx.t('Whitewash — all thirteen tricks!')
          : d.mendikot
            ? ctx.t('Mendikot — all four tens!')
            : '';
        parts.push(
          ctx.h(
            'div',
            {class: 'banner win'},
            ctx.h('span', {
              text: ctx.tVar('{team} took the deal — {tens} tens', {
                team: teamLabel(ctx, d.winnerTeam),
                tens: d.tens[d.winnerTeam],
              }),
            }),
            flavor ? ctx.h('div', {class: 'muted small', text: flavor}) : null
          )
        );
      }
    }
    if (v.phase === 'matchOver') {
      parts.push(
        ctx.h(
          'div',
          {class: 'banner win'},
          ctx.h('span', {
            text:
              v.matchWinnerTeam < 0
                ? ctx.t('Match tied')
                : ctx.tVar('{team} won the match', {team: teamLabel(ctx, v.matchWinnerTeam)}),
          })
        )
      );
    }
    return parts;
  },
};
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
  tagline: '4, 6, or 8 players · Pagat partnership',
  motif: '♦',
  engine: MENDI,

  roundNoun: 'Deal',
  scoreUnit: 'deals won',

  rules: [
    {
      h: 'The goal',
      p: 'Two equal teams with partners opposite. Four players receive thirteen cards each; the six/eight-player Pagat variant discards the four twos and deals 48 cards equally. Capture three or four tens to win, or split the tens two-and-two and take the majority of tricks. All four tens is a mendikot; all tricks is a whitewash. Pagat match ties are broken in favor of a mendikot.',
    },
    {
      h: 'First deal and Dehla Pakad',
      p: 'Pagat’s first-deal card draw can choose the dealer and split high cards against low cards, with partners opposite. Choose Dehla Pakad gathering to leave each trick in the centre until the same player wins two consecutive tricks; the final trick always gathers the accumulated pile.',
    },
    {
      h: 'Dehla Pakad Kots',
      p: 'In Dehla mode, the team with more tens wins the hand; two-and-two is tied. Taking all four tens wins a Kot, and seven consecutive hand wins also wins a Kot. Kots are the score; hand wins are tracked for the seven-hand Kot. An all-four-tens Kot by the non-dealing team passes the deal to the dealer’s partner; other results follow the source’s dealer rotation.',
    },
    {
      h: 'The play',
      p: 'The player to the dealer’s right leads any card. Everyone must follow the led suit if they can; only when nothing fits may you play anything — and under cut trump that slack card decides trump for the whole deal.',
    },
    {
      h: 'Winning a trick',
      p: 'A trick without trumps goes to the highest card of the led suit. Any trump in the trick beats them all. The trick winner gathers the cards and leads next.',
    },
    {
      h: 'Trump (hukum)',
      p: 'Choose cut, drawn, or band hukum before play. Cut reveals trump on the first slack card. Drawn shows a card before the deal and returns it to the pack. Band places one card face down: version (a) reveals it on the first slack and returns it to its owner; version (b) lets a player who cannot follow suit ask for an immediate reveal, then requires them to play trump if possible. Trump starts counting the moment it is revealed — a card of that suit played earlier in the same trick, or in an earlier trick, is not a trump.',
    },
    {
      h: 'Scoring',
      p: 'Three or four tens wins the deal for your team; two-and-two goes to the team with seven or more tricks. All four tens is a mendikot, and all thirteen tricks a whitewash — both are worth the teasing. A winning dealer passes to the right; a losing dealer repeats, unless the loss was a whitewash, which passes it to the partner.',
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
      case 'seating':
        return ctx.tVar('First draw: {dealer} deals; cards {cards}', {
          dealer: ctx.nameOf(ev.dealer),
          cards: (ev.cards ?? []).map((c) => `${c.rank}${c.suit}`).join(', '),
        });
      case 'deal':
        return ev.drawnCard
          ? ctx.tVar('Deal {n} — drawn trump {card}; returned before dealing', {
              n: ev.round,
              card: `${ev.drawnCard.rank}${ev.drawnCard.suit}`,
            })
          : ev.band
            ? ctx.tVar('Deal {n} — band trump is face down', {n: ev.round})
            : ctx.tVar('Deal {n} — cards dealt', {n: ev.round});
      case 'play':
        return ctx.tVar('{name} played {card}', {name: ctx.nameOf(ev.pid), card: `${ev.card.rank}${ev.card.suit}`});
      case 'trump':
        return ctx.tVar('{name} revealed trump: {suit}', {name: ctx.nameOf(ev.pid), suit: ev.suit});
      case 'bandRequest':
        return ctx.tVar('{name} asked for band trump', {name: ctx.nameOf(ev.pid)});
      case 'trick':
        if (ev.gathered === false) return ctx.tVar('{name} won — centre pile waits', {name: ctx.nameOf(ev.pid)});
        if (ev.gathered === true && ctx.v?.options?.gathering === 'consecutive') {
          return ctx.tVar('{name} gathered the centre pile', {name: ctx.nameOf(ev.pid)});
        }
        return ctx.tVar('{name} took the trick', {name: ctx.nameOf(ev.pid)});
      case 'dealEnd':
        if (ctx.v?.options?.gathering === 'consecutive') {
          if (ev.kot != null) {
            return ctx.tVar('{team} won a Kot — {reason}', {
              team: teamLabel(ctx, ev.kot),
              reason: ev.kotReason === 'streak' ? ctx.t('seven consecutive hands') : ctx.t('all four tens'),
            });
          }
          return ev.winnerTeam < 0
            ? ctx.t('Hand tied — no hand win')
            : ctx.tVar('{team} won the hand — {tens} tens', {
                team: teamLabel(ctx, ev.winnerTeam),
                tens: ev.tens[ev.winnerTeam],
              });
        }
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
        text: ctx.t('Partners sit opposite. Pagat also supports six or eight players with the four twos removed.'),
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
    const legal = MENDI.legalCards(hand, v.leadSuit, v.bandRequest?.pid === ctx.me ? v.trump : null);
    const playable = legal.some((c) => c.rank === card.rank && c.suit === card.suit);
    return playable ? {type: 'PLAY', card: hand[index]} : null;
  },

  playPanels(ctx) {
    const v = ctx.v;
    const myTurn = v.turnPlayerId === ctx.me;
    const legal = new Set(
      MENDI.legalCards(ctx.myHand, v.leadSuit, v.bandRequest?.pid === ctx.me ? v.trump : null)
        .map((c) => `${c.rank}${c.suit}`)
    );
    const canAsk = myTurn && v.options?.hukum === 'band-b' && v.bandCard && !v.bandRevealed &&
      v.leadSuit && !ctx.myHand.some((c) => c.suit === v.leadSuit);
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
        v.options?.gathering === 'consecutive'
          ? ctx.h('div', {
              class: 'muted small',
              text: ctx.tVar('Centre pile · {n} cards{last}', {
                n: v.centre?.length ?? 0,
                last: v.lastTrickWinner ? ctx.tVar(' · last winner {name}', {name: ctx.nameOf(v.lastTrickWinner)}) : '',
              }),
            })
          : null,
        v.seatingDraw?.length
          ? ctx.h('div', {
              class: 'muted small',
              text: ctx.tVar('First draw · dealer {name} · {cards}', {
                name: ctx.nameOf(v.players[v.dealerIdx]),
                cards: v.seatingDraw.map((c) => `${c.rank}${c.suit}`).join(', '),
              }),
            })
          : null,
        ctx.h('div', {
          class: 'muted small',
          text: v.trump
            ? ctx.tVar('Trump: {suit}', {suit: v.trump})
            : v.bandCard && !v.bandRevealed
              ? ctx.t('Band trump is face down')
              : ctx.t('Trump not yet cut — the first slack card decides it'),
        }),
        v.bandCard && !v.bandRevealed
          ? ctx.h(
              'div',
              {class: 'drawn-trump'},
              ctx.h('span', {class: 'card back', 'aria-label': 'Face-down band trump'}),
              ctx.h('span', {
                class: 'muted small',
                text: ctx.window?.bandCard
                  ? ctx.tVar('Your set-aside card: {card}', {card: `${ctx.window.bandCard.rank}${ctx.window.bandCard.suit}`})
                  : ctx.t('Band trump — face down until revealed'),
              }),
              canAsk
                ? ctx.h('button', {class: 'btn small', onclick: () => ctx.submit({type: 'REVEAL'})}, 'Ask for trump (b)')
                : null
            )
          : null,
        v.bandCard?.card
          ? ctx.h(
              'div',
              {class: 'drawn-trump'},
              ctx.cardEl(v.bandCard.card, 'small'),
              ctx.h('span', {class: 'muted small', text: ctx.t('Band trump revealed; card returned to its owner')})
            )
          : null,
        v.drawnTrumpCard
          ? ctx.h(
              'div',
              {class: 'drawn-trump'},
              ctx.cardEl(v.drawnTrumpCard, 'small'),
              ctx.h('span', {
                class: 'muted small',
                text: ctx.t('Drawn trump — returned to the pack before the deal'),
              })
            )
          : null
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
              text: v.options?.gathering === 'consecutive'
                ? ctx.tVar('{kots} Kots · {hands} hands', {kots: v.kots[team], hands: v.handWins[team]})
                : ctx.tVar('{tens} tens · {tricks} tricks', {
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
      if (v.options?.gathering === 'consecutive') {
        const kot = d.kot != null;
        parts.push(
          ctx.h(
            'div',
            {class: `banner ${d.winnerTeam >= 0 ? 'win' : ''}`},
            ctx.h('span', {
              text: kot
                ? ctx.tVar('{team} won a Kot — {reason}', {
                    team: teamLabel(ctx, d.kot),
                    reason: d.kotReason === 'streak' ? ctx.t('seven consecutive hands') : ctx.t('all four tens'),
                  })
                : d.winnerTeam < 0
                  ? ctx.t('Hand tied — no hand win')
                  : ctx.tVar('{team} won the hand — {tens} tens', {
                      team: teamLabel(ctx, d.winnerTeam),
                      tens: d.tens[d.winnerTeam],
                    }),
            })
          )
        );
      } else if (d.winnerTeam < 0) {
        parts.push(
          ctx.h('div', {class: 'banner'}, ctx.h('span', {text: ctx.t('Deal tied — no points')}))
        );
      } else {
        const flavor = d.whitewash
          ? ctx.tVar('Whitewash — all {n} tricks!', {n: v.totalTricks ?? 13})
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
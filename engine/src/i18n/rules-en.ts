// English texts for rule codes (eng.rule.<code>) and the rules guide (eng.guide.<game>); same key set as rules-fi.ts.
// Guide: one key per game, lines separated by a newline; each line is one rule/interpretation.

export const ENG_RULES_EN: Readonly<Record<string, string>> = {
  // ---- Generic ----
  'eng.rule.generic.illegal': 'This move is not allowed in the current situation.',
  'eng.rule.generic.notYourTurn': "It's not your turn.",
  'eng.rule.generic.finished': 'The game has already ended.',
  'eng.rule.generic.invalid': 'Invalid move.',

  // ---- Paskahousu ----
  'eng.rule.paskahousu.lowerRank': 'The top of the pile is {topRank}: you may not play a lower card ({cardRank}); the card must be at least as high.',
  'eng.rule.paskahousu.onTwoOnlyTwo': 'Only another two may be played on a hard two.',
  'eng.rule.paskahousu.twoNotOnBurner': 'A two may not be played on a burner card ({topRank}).',
  'eng.rule.paskahousu.redTwoOrdinary': 'A red two is an ordinary lowest card: it can only go on an empty table or on another red two (the top is {topRank}).',
  'eng.rule.paskahousu.minRankForFaceCards': 'A face card (J, Q, K) may only be played when the top of the pile is at least {minRank} (now {topRank}).',
  'eng.rule.paskahousu.noFaceOnEmptyWhileDeck': 'A face card may not be played on an empty table while the draw pile still has cards.',
  'eng.rule.paskahousu.aceOnlyOnFace': 'An ace may only be played on a face card (J, Q, K); the top of the pile is {topRank}.',
  'eng.rule.paskahousu.tenOnlyOnLow': 'A 10 may only be played on a 2–9; the top of the pile is {topRank}.',
  'eng.rule.paskahousu.fourChoicePending': 'Four of a kind is on the pile: choose Burn or Do not burn.',
  'eng.rule.paskahousu.noFourChoice': 'There is no four-of-a-kind choice right now.',
  'eng.rule.paskahousu.multiCardMaxRank': 'You may play several cards at once only up to rank {maxRank}.',
  'eng.rule.paskahousu.twoSingle': 'Twos are played one at a time.',
  'eng.rule.paskahousu.burnerSingle': 'Burner cards (10 and ace) are played one at a time.',
  'eng.rule.paskahousu.sameRankOnly': 'Only cards of the same rank may be played together.',
  'eng.rule.paskahousu.deadPile': 'A burner played on an empty table stayed on the pile: the next player must pick up the pile.',
  'eng.rule.paskahousu.burnPending': 'A burn has been claimed: you can only call bluff or accept.',
  'eng.rule.paskahousu.swapPhase': 'Swap phase: swap a hand card with a table card or declare yourself ready.',
  'eng.rule.paskahousu.swapOver': 'The swap phase is already over.',
  'eng.rule.paskahousu.noTableCards': 'This game has no table or hidden cards.',
  'eng.rule.paskahousu.tableAfterHand': 'Table cards are played only after the draw pile and your hand are empty.',
  'eng.rule.paskahousu.hiddenNotYet': 'Hidden cards are played only after the draw pile and your hand are empty.',
  'eng.rule.paskahousu.hiddenAfterTable': 'Hidden cards are played only after all face-up table cards have been played.',
  'eng.rule.paskahousu.tryDeckNoDeck': 'The draw pile is empty, so you cannot try the deck.',
  'eng.rule.paskahousu.tryDeckEmptyPile': 'With an empty pile you cannot try the deck: play a card from your hand.',
  'eng.rule.paskahousu.tryDeckHasPlay': 'You may try the deck only when you have no playable card in hand.',
  'eng.rule.paskahousu.pickUpEmpty': 'The pile is empty and cannot be picked up.',
  'eng.rule.paskahousu.noChallenge': 'You can call bluff or accept only in bluff mode after a face-down play.',

  // ---- Casino and laistocasino ----
  'eng.rule.casino.oneCardAtATime': 'You play one hand card at a time.',
  'eng.rule.casino.captureSum': 'The values of the captured table cards must add up to exactly the value of your hand card ({value}); you may take several groups if each group adds up to {value}.',
  'eng.rule.casino.mustCapture': 'Forced capture: if the played card can capture, you may not trail it; you must capture with it.',
  'eng.rule.casino.ownBuildFirst': 'You own a build: you must capture it or build on it; you cannot trail a card.',
  'eng.rule.casino.noBuilding': 'There is no building in this game.',

  // ---- Ristiseiska ----
  'eng.rule.ristiseiska.mustGive': 'You must give one of your cards to the asking player.',
  'eng.rule.ristiseiska.oneCardOnly': 'You play one card per turn.',
  'eng.rule.ristiseiska.firstSevenOfClubs': 'The first card is always the seven of clubs.',
  'eng.rule.ristiseiska.sevenAlreadyOpen': 'The seven of this suit ({rowSuit}) has already been played.',
  'eng.rule.ristiseiska.openWithSeven': 'The row of {rowSuit} opens only with the seven.',
  'eng.rule.ristiseiska.sixBeforeEight': 'The eight of {rowSuit} can be played only after the six of the same suit.',
  'eng.rule.ristiseiska.aceNotReady': 'The ace is played only once the row has reached the two (A = 1, low end) or the king (A = 14, high end).',
  'eng.rule.ristiseiska.aceNotChosen': 'The ace cannot be played before its value is chosen: the first player to play a 2 or a king chooses it.',
  'eng.rule.ristiseiska.fiveNeedsSixAndEight': 'The five of {rowSuit} can be played only after both the six and the eight of the same suit.',
  'eng.rule.ristiseiska.nextBoth': 'The row of {rowSuit} continues only with an adjacent card: {lowRank} downwards or {highRank} upwards.',
  'eng.rule.ristiseiska.nextLow': 'The row of {rowSuit} continues downwards with {lowRank}.',
  'eng.rule.ristiseiska.nextHigh': 'The row of {rowSuit} continues upwards with {highRank}.',
  'eng.rule.ristiseiska.rowFull': 'The row of {rowSuit} is already complete.',
  'eng.rule.ristiseiska.mustPlay': 'You have a playable card, so you cannot pass.',

  // ---- Seiskanvaihto ----
  'eng.rule.seiskanvaihto.suitOrRank': 'You may play only {currentSuit} or the same number as the top card ({topRank}); a seven always goes (not on a seven).',
  'eng.rule.seiskanvaihto.sameRankOnly': 'Only cards of the same number may be played together.',
  'eng.rule.seiskanvaihto.sevenAlone': 'A seven is played alone, and a new suit is named.',
  'eng.rule.seiskanvaihto.noSevenOnSeven': 'A seven may not be played on a seven.',
  'eng.rule.seiskanvaihto.noEndWithSeven': 'You may not finish with a seven: it cannot be your last card.',
  'eng.rule.seiskanvaihto.endWithSingle': 'The last card must be played alone, not in a multi-card play.',
  'eng.rule.seiskanvaihto.drawOnlyIfNoPlay': 'You may draw only if you have no playable card in hand.',
  'eng.rule.seiskanvaihto.maxDraws': 'You have already drawn the maximum number of cards ({max}) this turn.',
  'eng.rule.seiskanvaihto.nothingToDraw': 'There is nothing to draw.',
  'eng.rule.seiskanvaihto.passNeedsDraws': 'You may pass only after drawing the maximum number of cards or when there is nothing to draw.',
  'eng.rule.seiskanvaihto.noPassWithSeven': 'You hold a playable seven, which you may not hold back.',
  'eng.rule.seiskanvaihto.drawFirst': 'Nothing to play: draw a card first.',

  // ---- Ristikontra ----
  'eng.rule.ristikontra.redKing': 'A second red king may only be played in the final tricks (tricks left: at most {count}). The first red king has already been played.',
  'eng.rule.ristikontra.fourthKing': 'The fourth king may not be played from hand until the draw pile is empty.',
  'eng.rule.ristikontra.sameRankLead': 'The same rank ({cardRank}) may not lead a new trick more than {max} times in a row.',
  'eng.rule.ristikontra.deckEmpty': 'The draw pile is empty.',
  'eng.rule.ristikontra.oneCardOnly': 'You play one card per turn.',

  // ---- Marjapussi ----
  'eng.rule.marjapussi.mustAnswer': 'Your partner asked you: answer the question first.',
  'eng.rule.marjapussi.noQuestion': 'There is no question to answer.',
  'eng.rule.marjapussi.leaderOnly': 'Only the trick winner can declare or ask, before leading.',
  'eng.rule.marjapussi.oneActionPerTrick': 'One declaration or question per trick won.',
  'eng.rule.marjapussi.askFourOnly': 'You can ask your partner only in the four-player game.',
  'eng.rule.marjapussi.alreadyDeclared': 'The suit ({cardSuit}) has already been declared.',
  'eng.rule.marjapussi.noMarriage': 'You do not hold a king and queen pair in {cardSuit}.',
  'eng.rule.marjapussi.oneCardOnly': 'You play one card to the trick.',
  'eng.rule.marjapussi.mustLeadSuit': 'You must lead {cardSuit} (declaration obligation).',
  'eng.rule.marjapussi.aceLead': 'If you hold an ace, you must lead an ace (ace rule).',
  'eng.rule.marjapussi.spadeLead': 'Without an ace and before trump is declared you must lead a spade if you have one (spade rule).',
  'eng.rule.marjapussi.followSuit': 'Follow suit: you must play the suit led ({cardSuit}).',
  'eng.rule.marjapussi.mustOvertake': 'Overtake rule: you must play a higher {cardSuit} if you can.',
  'eng.rule.marjapussi.mustTrump': 'You have no card of the suit led: you must play trump ({cardSuit}).',
  'eng.rule.marjapussi.mustOvertrump': 'The trick has already been trumped: overtrump if you can.',

  // ---- Ramina ----
  'eng.rule.ramina.noRestAt9': 'You may not rest at nine points.',
  'eng.rule.ramina.maxRests': 'You cannot rest: you have already rested the allowed number of deals ({count}) in a row.',
  'eng.rule.ramina.decideFirst': 'First decide whether you play or rest.',
  'eng.rule.ramina.exchangeFirst': 'This is the exchange phase: exchange cards or stand pat.',
  'eng.rule.ramina.dealerMustDiscard': 'The dealer must take the trump card and discard at least one card.',
  'eng.rule.ramina.maxExchange.one': 'You may exchange at most {count} card.',
  'eng.rule.ramina.maxExchange.other': 'You may exchange at most {count} cards.',
  'eng.rule.ramina.tricksPhase': 'Tricks are being played now: play a card.',
  'eng.rule.ramina.oneCardOnly': 'You play one card to the trick.',
  'eng.rule.ramina.followSuit': 'Follow suit: you must play the suit led ({cardSuit}).',
  'eng.rule.ramina.mustTrump': 'You have no card of the suit led: you must play trump ({cardSuit}).',
  'eng.rule.ramina.mustOvertake': 'Overtake rule: play a card that wins the trick if you can.',

  // ---- Rules guide (one key per game; lines separated by a newline) ----
  'eng.guide.paskahousu':
    'Goal: get rid of your cards; the last player holding cards is the paskahousu (loser).\n' +
    'Play a card at least as high as the top of the pile (3 < … < K < A). Several cards of the same rank may be played together, depending on the settings.\n' +
    'A two is hard: it goes on anything except a 10 or an ace, and only a two goes on it. Only black twos are hard if the red two is set to be ordinary.\n' +
    'A 10 may only be played on a 2–9 and an ace only on a face card (J, Q, K); then they burn: the pile is removed and the burner continues. They may not be played on other cards. A burner played on an empty table stays on the pile and the next player must pick it up.\n' +
    'Four cards of the same rank on top of the pile (played by anyone): the player who made it chooses whether to burn the pile (and continue) or leave it (the turn passes on).\n' +
    'Nothing to play: try the top card of the draw pile (if any) or pick up the pile. You may also pick up the pile voluntarily.\n' +
    'Hands are refilled from the draw pile while it lasts. The holder of the red two starts.',
  'eng.guide.kasino':
    'Goal: collect points by capturing table cards with hand cards.\n' +
    'On your turn you play one hand card: either capture table cards whose values add up to the hand card, or trail the card to the table.\n' +
    'Hand values: ace 14, 2 of spades 15, 10 of diamonds 16; on the table ace 1, 2 of spades 2, 10 of diamonds 10. Capturing is never compulsory.\n' +
    'Sweep: clearing the table by capturing gives +1 point.\n' +
    'Scoring: most cards 1, most spades 2, 10 of diamonds 2, 2 of spades 1, aces 1 each, sweeps 1 each.\n' +
    'Captured cards form a face-down pile that you may not look at during the game.',
  'eng.guide.laistokasino':
    'Like casino, but points are avoided: whoever scores the most loses.\n' +
    'On your turn you play one hand card: capture table cards whose values add up to the hand card, or trail the card to the table.\n' +
    'Capturing is compulsory: if the played card can capture, it must do so. You may trail another card that cannot capture.\n' +
    'A sweep is a penalty (+1 point). The game ends after one round or when someone reaches the losing score, depending on the settings.',
  'eng.guide.ristiseiska':
    'Goal: be the first to get rid of all your cards.\n' +
    'All cards are dealt. The holder of the seven of clubs starts, and the first card is the seven of clubs.\n' +
    'A seven opens its suit: 6, 5 … 2 go below it and 8, 9 … K above it. Other sevens can be played at any time.\n' +
    'After a seven, the six of the same suit goes first, then the eight; the five can be played only once both the six and the eight of that suit are down.\n' +
    'The ace is 1 (default), 14, or chosen by the first player to play a 2 or a king, per the settings. A = 1: the ace ends the low side and once it is played A-6 are turned face down; the king ends the high side and 8-K are turned face down. A = 14: the ace ends the high side (8-A face down) and the two ends the low side (2-6 face down).\n' +
    'If you can play, you must. If you cannot: in the give game (default) the previous player chooses and gives you a card, in the take game you take a random card from the previous player\'s hand (other options: pass, pledge).',
  'eng.guide.seiskanvaihto':
    'Goal: be the first to get rid of all your cards.\n' +
    'Play the same suit or the same number as the top card; several cards of the same number may be played together.\n' +
    'A seven goes on anything (not on a seven): the player names a new suit, and you may not finish with a seven.\n' +
    'An ace forces drawing, depending on the settings. A queen reverses direction if that setting is on.\n' +
    'Nothing to play: draw (up to the allowed number), then pass. With one card left say "Lappu" (slip) – if you forget, you draw penalty cards.',
  'eng.guide.ristikontra':
    'Four players in two teams (seats 1+3 and 2+4). Points: A 11, 10 10, K 4, Q 3, J 2.\n' +
    'The leader leads a trick; the trick is won by whoever last played the number of the leading card (suit does not matter). One card per player; a card may also be played blind from the draw pile.\n' +
    'The same number may not lead a new trick more than the set number of times in a row; the fourth king may not be played before the draw pile is empty.\n' +
    'Any queen is a "akka": the team that wins a trick containing one is dirty and is cleansed by winning a red king in the last tricks.\n' +
    'The first red king goes hidden into the winner\'s won pile; a second one may not be played before the last tricks.\n' +
    'The losing team may suffer kusi (dirty), lappi (under 11 points) or kusilappi (both).',
  'eng.guide.marjapussi':
    'Goal: score exactly 12 points (over 12 -> 7 points).\n' +
    'A trick-taking game for 3 players on their own or 4 players in teams.\n' +
    'The trick winner may declare a king+queen pair: the first is trump (2 pts), later ones are small trumps (1 pt). In the four-player game you can also ask your partner for a pair.\n' +
    'You must follow suit; if you can beat the winning card of the suit led, you must. With no card of the suit led you must play trump if you have it.\n' +
    'Before trump is declared the leader must lead an ace, and without an ace a spade (if held).\n' +
    'Deal points: trump 2, small trumps 1 each, most "matti" (aces and tens) 1, last trick 1.',
  'eng.guide.ramina':
    'Goal: be first to reach 10 points (one point per trick).\n' +
    'In each deal everyone decides whether to play or rest. Playing costs one chip into the pot; resting discards your cards.\n' +
    'Players exchange cards in turn (up to the allowed number), then the tricks are played.\n' +
    'You must follow suit; if you cannot, you must play trump. Overtake rule depending on the settings. The highest trump, or else the highest card of the suit led, wins the trick.\n' +
    'A player who played but won no trick "burns": points reset to zero and a chip goes into the pot. The winner takes the pot.',
};

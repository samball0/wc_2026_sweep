import type { WorldCupMatch } from "./espnClient";

export const SCORING_VALUES = {
  win: 3,
  redCard: 1,
  worldCupWinner: 10,
  zeroGroupPoints: 5,
  roundOf32: 2,
  mostGoalsAgainst: 3,
  topScorer: 3,
  goldenBall: 3,
  mostGoalsPerGame: 5,
  penaltyShootoutWin: 2,
} as const;

export type ScoringMetricKey =
  | "wins"
  | "redCards"
  | "worldCupWinner"
  | "zeroGroupPoints"
  | "roundOf32"
  | "mostGoalsAgainst"
  | "topScorer"
  | "goldenBall"
  | "mostGoalsPerGame"
  | "penaltyShootoutWins";

export type TeamScoringInput = {
  fifaCode: string;
  matchesPlayed: number;
  wins: number;
  losses: number;
  redCards: number;
  goalsFor: number;
  goalsAgainst: number;
  penaltyShootoutWins: number;
  groupPoints?: number;
  tournamentComplete?: boolean;
  isWorldCupWinner?: boolean;
  hasReachedRoundOf32?: boolean;
  hasMostGoalsAgainst?: boolean;
  hasTopScorer?: boolean;
  hasGoldenBallWinner?: boolean;
  hasMostGoalsPerGame?: boolean;
};

export type MetricBreakdown = {
  count: number;
  pointsPer: number;
  points: number;
};

export type TeamPointsBreakdown = {
  fifaCode: string;
  totalPoints: number;
  matchesPlayed: number;
  wins: number;
  losses: number;
  redCards: number;
  goalsFor: number;
  goalsAgainst: number;
  penaltyShootoutWins: number;
  groupPoints?: number;
  metrics: Record<ScoringMetricKey, MetricBreakdown>;
};

export type LeaderboardTeamRow = {
  country: string;
  fifa_code: string;
  logo?: string;
  points: number;
  matches_played: number;
  wins: number;
  losses: number;
  red_cards: number;
  goals_for: number;
  goals_against: number;
  zero_group_points: number;
  golden_boot?: number;
  golden_ball: number;
  round_of_32: number;
  most_goals_against: number;
  most_gpg: number;
  pen_wins: number;
};

export type LeaderboardParticipantRow = {
  participant: string;
  position: number | null;
  previous_position: number | null;
  movement: number;
  total_points: number;
  teams: LeaderboardTeamRow[];
};

export type MatchTeamDelta = {
  eventId: string;
  fifaCode: string;
  matchesPlayed: number;
  wins: number;
  losses: number;
  redCards: number;
  goalsFor: number;
  goalsAgainst: number;
  penaltyShootoutWins: number;
};

export type TopScorer = {
  player: string;
  team: string;
  fifaCode: string | null;
  goals: number;
};

export function calculateTeamPoints(
  input: TeamScoringInput
): TeamPointsBreakdown {
  const metrics: Record<ScoringMetricKey, MetricBreakdown> = {
    wins: metric(input.wins, SCORING_VALUES.win),
    redCards: metric(input.redCards, SCORING_VALUES.redCard),
    worldCupWinner: metric(
      input.tournamentComplete && input.isWorldCupWinner ? 1 : 0,
      SCORING_VALUES.worldCupWinner
    ),
    zeroGroupPoints: metric(
      input.matchesPlayed === 3 && input.losses === 3 ? 1 : 0,
      SCORING_VALUES.zeroGroupPoints
    ),
    roundOf32: metric(
      input.hasReachedRoundOf32 ? 1 : 0,
      SCORING_VALUES.roundOf32
    ),
    mostGoalsAgainst: metric(
      input.hasMostGoalsAgainst ? 1 : 0,
      SCORING_VALUES.mostGoalsAgainst
    ),
    topScorer: metric(input.hasTopScorer ? 1 : 0, SCORING_VALUES.topScorer),
    goldenBall: metric(
      input.hasGoldenBallWinner ? 1 : 0,
      SCORING_VALUES.goldenBall
    ),
    mostGoalsPerGame: metric(
      input.hasMostGoalsPerGame ? 1 : 0,
      SCORING_VALUES.mostGoalsPerGame
    ),
    penaltyShootoutWins: metric(
      input.penaltyShootoutWins,
      SCORING_VALUES.penaltyShootoutWin
    ),
  };

  return {
    fifaCode: input.fifaCode,
    totalPoints: Object.values(metrics).reduce(
      (total, item) => total + item.points,
      0
    ),
    matchesPlayed: input.matchesPlayed,
    wins: input.wins,
    losses: input.losses,
    redCards: input.redCards,
    goalsFor: input.goalsFor,
    goalsAgainst: input.goalsAgainst,
    penaltyShootoutWins: input.penaltyShootoutWins,
    groupPoints: input.groupPoints,
    metrics,
  };
}

export function aggregateTeamInputFromMatches(
  fifaCode: string,
  matches: WorldCupMatch[],
  bonuses: Partial<Omit<TeamScoringInput, "fifaCode">> = {}
): TeamScoringInput {
  const deltas = matches
    .filter((match) => match.completed)
    .flatMap(matchToTeamDeltas)
    .filter((delta) => delta.fifaCode === fifaCode);

  return {
    fifaCode,
    matchesPlayed: sum(deltas, "matchesPlayed"),
    wins: sum(deltas, "wins"),
    losses: sum(deltas, "losses"),
    redCards: sum(deltas, "redCards"),
    goalsFor: sum(deltas, "goalsFor"),
    goalsAgainst: sum(deltas, "goalsAgainst"),
    penaltyShootoutWins: sum(deltas, "penaltyShootoutWins"),
    ...bonuses,
  };
}

export function calculateTeamPointsFromMatches(
  fifaCode: string,
  matches: WorldCupMatch[],
  bonuses: Partial<Omit<TeamScoringInput, "fifaCode">> = {}
): TeamPointsBreakdown {
  return calculateTeamPoints(
    aggregateTeamInputFromMatches(fifaCode, matches, bonuses)
  );
}

export function matchToTeamDeltas(match: WorldCupMatch): MatchTeamDelta[] {
  if (!match.completed) {
    return [];
  }

  return match.teams
    .filter((team) => team.fifaCode !== null)
    .map((team) => ({
      eventId: match.eventId,
      fifaCode: team.fifaCode!,
      matchesPlayed: 1,
      wins: team.winner ? 1 : 0,
      losses: team.goalsFor < team.goalsAgainst ? 1 : 0,
      redCards: team.redCards,
      goalsFor: team.goalsFor,
      goalsAgainst: team.goalsAgainst,
      penaltyShootoutWins: team.penaltyShootoutWin ? 1 : 0,
    }));
}

export function getTeamsWithMostGoalsAgainst(
  inputs: TeamScoringInput[]
): string[] {
  const maxGoalsAgainst = Math.max(
    0,
    ...inputs.map((input) => input.goalsAgainst)
  );

  if (maxGoalsAgainst === 0) {
    return [];
  }

  return inputs
    .filter((input) => input.goalsAgainst === maxGoalsAgainst)
    .map((input) => input.fifaCode);
}

export function getTeamsWithMostGoalsPerGame(
  inputs: TeamScoringInput[]
): string[] {
  const rates = inputs
    .filter((input) => input.matchesPlayed > 0)
    .map((input) => ({
      fifaCode: input.fifaCode,
      rate: input.goalsFor / input.matchesPlayed,
    }));

  const maxRate = Math.max(0, ...rates.map((item) => item.rate));

  if (maxRate === 0) {
    return [];
  }

  return rates
    .filter((item) => item.rate === maxRate)
    .map((item) => item.fifaCode);
}

export function getTopScorers(data: { matches: WorldCupMatch[] }): TopScorer[] {
  const byPlayer = new Map<string, TopScorer>();

  for (const match of data.matches) {
    for (const goal of match.goals) {
      const scorer = goal.athletesInvolved?.[0];

      if (!scorer?.displayName || goal.ownGoal === true) {
        continue;
      }

      const team = match.teams.find(
        (candidate) =>
          candidate.espnTeamId !== null && candidate.espnTeamId === goal.team?.id
      );
      const key = `${scorer.displayName}|${team?.fifaCode ?? goal.team?.id ?? ""}`;
      const current = byPlayer.get(key);

      byPlayer.set(key, {
        player: scorer.displayName,
        team: team?.displayName ?? team?.fifaCode ?? "Unknown team",
        fifaCode: team?.fifaCode ?? null,
        goals: (current?.goals ?? 0) + 1,
      });
    }
  }

  return Array.from(byPlayer.values())
    .sort(
      (a, b) =>
        b.goals - a.goals ||
        a.player.localeCompare(b.player) ||
        a.team.localeCompare(b.team)
    )
    .slice(0, 10);
}

export function applyBreakdownsToLeaderboard(
  participants: LeaderboardParticipantRow[],
  breakdowns: TeamPointsBreakdown[]
): LeaderboardParticipantRow[] {
  const byCode = new Map(
    breakdowns.map((breakdown) => [breakdown.fifaCode, breakdown])
  );

  const nextParticipants = participants.map((participant) => {
    const teams = participant.teams.map((team) => {
      const breakdown = byCode.get(team.fifa_code);

      if (!breakdown) {
        return { ...team };
      }

      return applyBreakdownToTeamRow(team, breakdown);
    });

    return {
      ...participant,
      teams,
      total_points: teams.reduce((total, team) => total + team.points, 0),
    };
  });

  return rankParticipants(nextParticipants);
}

export function getTeamPoints(
  participants: LeaderboardParticipantRow[],
  fifaCode: string
): TeamPointsBreakdown | null {
  const team = participants
    .flatMap((participant) => participant.teams)
    .find((candidate) => candidate.fifa_code === fifaCode);

  if (!team) {
    return null;
  }

  return calculateTeamPoints(teamRowToScoringInput(team));
}

export function getParticipantPoints(
  participants: LeaderboardParticipantRow[],
  participantName: string
): {
  participant: string;
  totalPoints: number;
  teams: TeamPointsBreakdown[];
} | null {
  const participant = participants.find(
    (row) => row.participant === participantName
  );

  if (!participant) {
    return null;
  }

  const teams = participant.teams.map((team) =>
    calculateTeamPoints(teamRowToScoringInput(team))
  );

  return {
    participant: participant.participant,
    totalPoints: teams.reduce((total, team) => total + team.totalPoints, 0),
    teams,
  };
}

function applyBreakdownToTeamRow(
  team: LeaderboardTeamRow,
  breakdown: TeamPointsBreakdown
): LeaderboardTeamRow {
  const goldenBootCount = breakdown.metrics.topScorer.count;

  return {
    ...team,
    points: breakdown.totalPoints,
    matches_played: breakdown.matchesPlayed,
    wins: breakdown.wins,
    losses: breakdown.losses,
    red_cards: breakdown.redCards,
    goals_for: breakdown.goalsFor,
    goals_against: breakdown.goalsAgainst,
    zero_group_points: breakdown.metrics.zeroGroupPoints.count,
    golden_boot: goldenBootCount,
    golden_ball: breakdown.metrics.goldenBall.count,
    round_of_32: breakdown.metrics.roundOf32.count,
    most_goals_against: breakdown.metrics.mostGoalsAgainst.count,
    most_gpg: breakdown.metrics.mostGoalsPerGame.count,
    pen_wins: breakdown.penaltyShootoutWins,
  };
}

function rankParticipants(
  participants: LeaderboardParticipantRow[]
): LeaderboardParticipantRow[] {
  const sorted = [...participants].sort(
    (a, b) =>
      b.total_points - a.total_points ||
      a.participant.localeCompare(b.participant)
  );
  const rankByParticipant = new Map(
    sorted.map((participant, index) => [participant.participant, index + 1])
  );

  return participants.map((participant) => {
    const position = rankByParticipant.get(participant.participant) ?? null;
    const previousPosition = participant.position;

    return {
      ...participant,
      previous_position: previousPosition,
      position,
      movement:
        previousPosition !== null && position !== null
          ? previousPosition - position
          : 0,
    };
  });
}

function teamRowToScoringInput(team: LeaderboardTeamRow): TeamScoringInput {
  return {
    fifaCode: team.fifa_code,
    matchesPlayed: team.matches_played,
    wins: team.wins,
    losses: team.losses,
    redCards: team.red_cards,
    goalsFor: team.goals_for,
    goalsAgainst: team.goals_against,
    penaltyShootoutWins: team.pen_wins,
    hasReachedRoundOf32: team.round_of_32 > 0,
    hasTopScorer: (team.golden_boot ?? 0) > 0,
    hasGoldenBallWinner: team.golden_ball > 0,
    hasMostGoalsAgainst: team.most_goals_against > 0,
    hasMostGoalsPerGame: team.most_gpg > 0,
  };
}

function metric(count: number, pointsPer: number): MetricBreakdown {
  return {
    count,
    pointsPer,
    points: count * pointsPer,
  };
}

function sum<T extends Record<TKey, number>, TKey extends keyof T>(
  items: T[],
  key: TKey
): number {
  return items.reduce((total, item) => total + item[key], 0);
}

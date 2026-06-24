import type { WorldCupMatch } from "./espnClient";
import {
  aggregateTeamInputFromMatches,
  applyBreakdownsToLeaderboard,
  calculateTeamPoints,
  getTeamsWithMostGoalsAgainst,
  getTeamsWithMostGoalsPerGame,
  getTopScorers,
  type LeaderboardParticipantRow,
  type LeaderboardTeamRow,
  type TeamPointsBreakdown,
  type TeamScoringInput,
} from "./scoring";

export type { LeaderboardParticipantRow, LeaderboardTeamRow };

export type LeaderboardData = {
  competition?: string;
  schema_version?: number;
  created_date?: string;
  last_updated?: string | null;
  leaderboard: LeaderboardParticipantRow[];
  processed_events?: string[];
  published_rundowns?: string[];
};

export type ParticipantStanding = LeaderboardParticipantRow & {
  computedPoints: number;
  rank: number;
};

export type TeamStanding = LeaderboardTeamRow & {
  participant: string;
  rank: number;
};

export type TournamentBonusByTeam = Record<
  string,
  Partial<Omit<TeamScoringInput, "fifaCode">>
>;

export type RecalculateLeaderboardOptions = {
  bonusesByTeam?: TournamentBonusByTeam;
  updatedAt?: string;
};

export type RecalculateLeaderboardResult = {
  data: LeaderboardData;
  breakdowns: TeamPointsBreakdown[];
};

export function rankParticipants(
  rows: LeaderboardParticipantRow[]
): ParticipantStanding[] {
  return rows
    .map((row) => ({
      ...row,
      computedPoints: row.teams.reduce((total, team) => total + team.points, 0),
    }))
    .sort(
      (a, b) =>
        b.computedPoints - a.computedPoints ||
        a.participant.localeCompare(b.participant)
    )
    .map((row, index) => ({ ...row, rank: index + 1 }));
}

export function rankTeams(rows: LeaderboardParticipantRow[]): TeamStanding[] {
  return rows
    .flatMap((participant) =>
      participant.teams.map((team) => ({
        ...team,
        participant: participant.participant,
      }))
    )
    .sort(
      (a, b) =>
        b.points - a.points ||
        b.wins - a.wins ||
        a.country.localeCompare(b.country) ||
        a.participant.localeCompare(b.participant)
    )
    .map((team, index) => ({ ...team, rank: index + 1 }));
}

export function getTeamCodes(rows: LeaderboardParticipantRow[]): string[] {
  return Array.from(
    new Set(
      rows.flatMap((participant) =>
        participant.teams.map((team) => team.fifa_code)
      )
    )
  ).sort((a, b) => a.localeCompare(b));
}

export function findParticipantTeam(
  rows: LeaderboardParticipantRow[],
  fifaCode: string
): Array<{ participant: string; team: LeaderboardTeamRow }> {
  return rows.flatMap((participant) =>
    participant.teams
      .filter((team) => team.fifa_code === fifaCode)
      .map((team) => ({ participant: participant.participant, team }))
  );
}

export function buildTeamInputsFromMatches(
  rows: LeaderboardParticipantRow[],
  matches: WorldCupMatch[],
  bonusesByTeam: TournamentBonusByTeam = {}
): TeamScoringInput[] {
  return getTeamCodes(rows).map((fifaCode) =>
    aggregateTeamInputFromMatches(fifaCode, matches, bonusesByTeam[fifaCode])
  );
}

export function buildTeamBreakdownsFromMatches(
  rows: LeaderboardParticipantRow[],
  matches: WorldCupMatch[],
  bonusesByTeam: TournamentBonusByTeam = {}
): TeamPointsBreakdown[] {
  const inputs = buildTeamInputsFromMatches(rows, matches, bonusesByTeam);
  const mostGoalsAgainst = new Set(getTeamsWithMostGoalsAgainst(inputs));
  const mostGoalsPerGame = new Set(getTeamsWithMostGoalsPerGame(inputs));
  const topScorerTeams = new Set(getTopScorerTeams(matches));

  return inputs.map((input) =>
    calculateTeamPoints({
      ...input,
      hasMostGoalsAgainst:
        input.hasMostGoalsAgainst ?? mostGoalsAgainst.has(input.fifaCode),
      hasMostGoalsPerGame:
        input.hasMostGoalsPerGame ?? mostGoalsPerGame.has(input.fifaCode),
      hasTopScorer:
        input.hasTopScorer ?? topScorerTeams.has(input.fifaCode),
    })
  );
}

function getTopScorerTeams(matches: WorldCupMatch[]): string[] {
  const scorers = getTopScorers({ matches });
  const topGoals = scorers[0]?.goals ?? 0;

  if (topGoals === 0) {
    return [];
  }

  return Array.from(
    new Set(
      scorers
        .filter((scorer) => scorer.goals === topGoals && scorer.fifaCode !== null)
        .map((scorer) => scorer.fifaCode!)
    )
  );
}

export function recalculateLeaderboardFromMatches(
  data: LeaderboardData,
  matches: WorldCupMatch[],
  options: RecalculateLeaderboardOptions = {}
): RecalculateLeaderboardResult {
  const breakdowns = buildTeamBreakdownsFromMatches(
    data.leaderboard,
    matches,
    options.bonusesByTeam
  );
  const leaderboard = applyBreakdownsToLeaderboard(data.leaderboard, breakdowns);
  const processedEvents = Array.from(
    new Set([
      ...(data.processed_events ?? []),
      ...matches.filter((match) => match.completed).map((match) => match.eventId),
    ])
  );

  return {
    data: {
      ...data,
      last_updated: options.updatedAt ?? new Date().toISOString(),
      leaderboard,
      processed_events: processedEvents,
    },
    breakdowns,
  };
}

export function summarizeLeaderboard(rows: LeaderboardParticipantRow[]): {
  participants: number;
  teams: number;
  leader: ParticipantStanding | null;
} {
  const participants = rankParticipants(rows);

  return {
    participants: rows.length,
    teams: rows.reduce((total, participant) => total + participant.teams.length, 0),
    leader: participants[0] ?? null,
  };
}

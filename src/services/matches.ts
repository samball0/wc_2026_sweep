import type { WorldCupMatch, WorldCupTeamResult } from "./espnClient";
import { SCORING_VALUES } from "./scoring";

export type MatchSweepPointsBreakdown = {
  win: number;
  red_cards: number;
  penalty_shootout_win: number;
};

export type StoredMatchTeamResult = WorldCupTeamResult & {
  score: number | null;
  sweep_points_gained: number;
  sweep_points_breakdown: MatchSweepPointsBreakdown;
};

export type StoredMatch = Omit<WorldCupMatch, "teams"> & {
  kickoff: string | null;
  stored_at: string;
  teams: StoredMatchTeamResult[];
  rundown: {
    published: boolean;
    path: string | null;
    published_at: string | null;
  };
};

export type MatchesData = {
  competition: string;
  source: {
    provider: "espn";
    league: string;
  };
  updated_at: string | null;
  matches: StoredMatch[];
};

export function createEmptyMatchesData(): MatchesData {
  return {
    competition: "WC 2026 sweep",
    source: {
      provider: "espn",
      league: "fifa.world",
    },
    updated_at: null,
    matches: [],
  };
}

export function getProcessedEventIds(data: MatchesData): Set<string> {
  return new Set(data.matches.map((match) => match.eventId));
}

export function storedMatchFromWorldCupMatch(
  match: WorldCupMatch,
  storedAt = new Date().toISOString()
): StoredMatch {
  return {
    ...match,
    kickoff: match.date,
    stored_at: storedAt,
    teams: match.teams.map(storedTeamFromWorldCupTeam),
    rundown: {
      published: false,
      path: null,
      published_at: null,
    },
  };
}

function storedTeamFromWorldCupTeam(
  team: WorldCupTeamResult
): StoredMatchTeamResult {
  const breakdown: MatchSweepPointsBreakdown = {
    win: team.winner ? SCORING_VALUES.win : 0,
    red_cards: team.redCards * SCORING_VALUES.redCard,
    penalty_shootout_win: team.penaltyShootoutWin
      ? SCORING_VALUES.penaltyShootoutWin
      : 0,
  };

  return {
    ...team,
    score: team.score,
    sweep_points_gained: Object.values(breakdown).reduce(
      (total, points) => total + points,
      0
    ),
    sweep_points_breakdown: breakdown,
  };
}

export function mergeStoredMatches(
  data: MatchesData,
  matches: StoredMatch[],
  updatedAt = new Date().toISOString()
): MatchesData {
  const byEventId = new Map(
    data.matches.map((match) => [
      match.eventId,
      normalizeStoredMatch(match),
    ])
  );

  for (const match of matches) {
    const existing = byEventId.get(match.eventId);

    byEventId.set(match.eventId, {
      ...existing,
      ...match,
      rundown: existing?.rundown ?? match.rundown,
    });
  }

  return {
    ...data,
    updated_at: updatedAt,
    matches: Array.from(byEventId.values()).sort((a, b) =>
      (a.kickoff ?? "").localeCompare(b.kickoff ?? "")
    ),
  };
}

function normalizeStoredMatch(match: StoredMatch): StoredMatch {
  return {
    ...match,
    teams: match.teams.map((team) =>
      "sweep_points_gained" in team
        ? team
        : storedTeamFromWorldCupTeam(team)
    ),
  };
}

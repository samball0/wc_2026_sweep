import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { EspnClient, type WorldCupMatch } from "../src/services/espnClient";
import {
  recalculateLeaderboardFromMatches,
  type LeaderboardData,
  type TournamentBonusByTeam,
} from "../src/services/leaderboard";
import {
  createEmptyMatchesData,
  mergeStoredMatches,
  storedMatchFromWorldCupMatch,
  type MatchesData,
} from "../src/services/matches";
import {
  getDueUnprocessedScheduleMatches,
  type ScheduleData,
  type ScheduleMatch,
} from "../src/services/schedule";

const repoRoot = process.cwd();
const leaderboardPath = resolve(repoRoot, "leaderboard.json");
const matchesPath = resolve(repoRoot, "matches.json");
const schedulePath = resolve(repoRoot, "schedule.json");
const now = new Date(process.env.WC_SWEEP_NOW ?? Date.now());
const updatedAt = now.toISOString();

export type UpdateLeaderboardResult = {
  dueScheduleEntries: number;
  completedMatchesAddedOrRefreshed: number;
  storedMatchesTotal: number;
  leaderboardPath: string;
};

export async function updateLeaderboard(): Promise<UpdateLeaderboardResult> {
  const [leaderboard, storedMatches, schedule] = await Promise.all([
    readJson<LeaderboardData>(leaderboardPath),
    readJsonOrDefault<MatchesData>(matchesPath, createEmptyMatchesData()),
    readJson<ScheduleData>(schedulePath),
  ]);

  const client = new EspnClient();
  const dueMatches = getDueUnprocessedScheduleMatches(
    schedule,
    storedMatches,
    now
  );
  const fetchedMatches = dueMatches.length
    ? await fetchDueMatches(client, dueMatches)
    : [];
  const completedMatches = fetchedMatches.filter((match) => match.completed);
  const matchesForScoring = mergeMatchesForScoring(
    storedMatches.matches,
    completedMatches
  );
  const roundOf32Teams = await fetchRoundOf32Teams(client, schedule, leaderboard);
  const nextLeaderboard = recalculateLeaderboardFromMatches(
    leaderboard,
    matchesForScoring,
    {
      updatedAt,
      bonusesByTeam: buildRoundOf32Bonuses(roundOf32Teams),
    }
  ).data;
  const nextMatches = mergeStoredMatches(
    storedMatches,
    completedMatches.map((match) =>
      storedMatchFromWorldCupMatch(match, updatedAt)
    ),
    updatedAt
  );

  await writeJson(leaderboardPath, nextLeaderboard);
  await writeJson(matchesPath, nextMatches);

  console.log(`Due schedule entries: ${dueMatches.length}`);
  console.log(
    `Completed ESPN matches added or refreshed: ${completedMatches.length}`
  );
  console.log(`Round of 32 teams from ESPN fixtures: ${roundOf32Teams.length}`);
  console.log(`Stored matches total: ${nextMatches.matches.length}`);
  console.log(`Updated ${leaderboardPath}`);

  return {
    dueScheduleEntries: dueMatches.length,
    completedMatchesAddedOrRefreshed: completedMatches.length,
    storedMatchesTotal: nextMatches.matches.length,
    leaderboardPath,
  };
}

async function fetchDueMatches(
  client: EspnClient,
  dueMatches: ScheduleMatch[]
) {
  const dueEventIds = new Set(dueMatches.map((match) => match.event_id));
  const dates = Array.from(
    new Set(dueMatches.map((match) => match.kickoff.slice(0, 10)))
  ).sort();
  const fetchedMatches = await client.getMatchesForDateRange(
    dates[0],
    dates[dates.length - 1]
  );

  return fetchedMatches.filter((match) => dueEventIds.has(match.eventId));
}

async function fetchRoundOf32Teams(
  client: EspnClient,
  schedule: ScheduleData,
  leaderboard: LeaderboardData
): Promise<string[]> {
  const roundOf32Fixtures = schedule.matches
    .filter((match) => match.stage === "round-of-32")
    .sort((a, b) => a.kickoff.localeCompare(b.kickoff));

  if (roundOf32Fixtures.length === 0) {
    return [];
  }

  const fixtureEventIds = new Set(
    roundOf32Fixtures.map((match) => match.event_id)
  );
  const sweepTeamCodes = getSweepTeamCodes(leaderboard);
  const firstDate = roundOf32Fixtures[0].kickoff.slice(0, 10);
  const lastDate = roundOf32Fixtures[roundOf32Fixtures.length - 1].kickoff.slice(
    0,
    10
  );
  const fixtures = await client.getMatchesForDateRange(firstDate, lastDate);

  return Array.from(
    new Set(
      fixtures
        .filter((match) => fixtureEventIds.has(match.eventId))
        .flatMap((match) => match.teams)
        .map((team) => team.fifaCode)
        .filter(
          (fifaCode): fifaCode is string =>
            fifaCode !== null && sweepTeamCodes.has(fifaCode)
        )
    )
  ).sort((a, b) => a.localeCompare(b));
}

function buildRoundOf32Bonuses(teamCodes: string[]): TournamentBonusByTeam {
  return Object.fromEntries(
    teamCodes.map((fifaCode) => [fifaCode, { hasReachedRoundOf32: true }])
  );
}

function getSweepTeamCodes(leaderboard: LeaderboardData): Set<string> {
  return new Set(
    leaderboard.leaderboard.flatMap((participant) =>
      participant.teams.map((team) => team.fifa_code)
    )
  );
}

function mergeMatchesForScoring(
  storedMatches: WorldCupMatch[],
  completedMatches: WorldCupMatch[]
): WorldCupMatch[] {
  const byEventId = new Map(
    storedMatches.map((match) => [match.eventId, match])
  );

  for (const match of completedMatches) {
    byEventId.set(match.eventId, match);
  }

  return Array.from(byEventId.values()).sort((a, b) =>
    (a.date ?? "").localeCompare(b.date ?? "")
  );
}

async function readJson<T>(path: string): Promise<T> {
  return JSON.parse(await readFile(path, "utf8")) as T;
}

async function readJsonOrDefault<T>(path: string, fallback: T): Promise<T> {
  try {
    return await readJson<T>(path);
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      return fallback;
    }

    throw error;
  }
}

async function writeJson(path: string, data: unknown): Promise<void> {
  await writeFile(path, `${JSON.stringify(data, null, 2)}\n`, "utf8");
}

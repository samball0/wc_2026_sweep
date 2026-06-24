import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { EspnClient, type WorldCupMatch } from "../src/services/espnClient";
import {
  recalculateLeaderboardFromMatches,
  type LeaderboardData,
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
  const nextLeaderboard = recalculateLeaderboardFromMatches(
    leaderboard,
    matchesForScoring,
    { updatedAt }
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

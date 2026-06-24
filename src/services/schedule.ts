import type { MatchesData } from "./matches";

export type ScheduleTeam = {
  fifa_code: string | null;
  country: string;
};

export type ScheduleMatch = {
  event_id: string;
  kickoff: string;
  stage: string | null;
  teams: ScheduleTeam[];
};

export type ScheduleData = {
  matches: ScheduleMatch[];
};

export function getDueUnprocessedScheduleMatches(
  schedule: ScheduleData,
  matches: MatchesData,
  now = new Date()
): ScheduleMatch[] {
  const processedEventIds = new Set(matches.matches.map((match) => match.eventId));
  const nowTime = now.getTime();

  return schedule.matches.filter((match) => {
    const kickoffTime = new Date(match.kickoff).getTime();

    return (
      Number.isFinite(kickoffTime) &&
      kickoffTime <= nowTime &&
      !processedEventIds.has(match.event_id)
    );
  });
}

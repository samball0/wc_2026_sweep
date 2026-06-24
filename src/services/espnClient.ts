export const ESPN_SOCCER_SITE_BASE_URL =
  "https://site.api.espn.com/apis/site/v2/sports/soccer";

export const ESPN_SOCCER_CORE_V2_BASE_URL =
  "https://sports.core.api.espn.com/v2/sports/soccer";

export const ESPN_SOCCER_CORE_V3_BASE_URL =
  "https://sports.core.api.espn.com/v3/sports/soccer";

export const FIFA_WORLD_CUP_LEAGUE = "fifa.world";

export type FetchLike = (
  input: string,
  init?: RequestInit
) => Promise<Pick<Response, "ok" | "status" | "statusText" | "json">>;

export type EspnClientOptions = {
  league?: string;
  siteBaseUrl?: string;
  coreV2BaseUrl?: string;
  coreV3BaseUrl?: string;
  fetchImpl?: FetchLike;
};

export type EspnScoreboardParams = {
  dates?: string | Date | { start: string | Date; end: string | Date };
  limit?: number;
  seasontype?: number | string;
};

export type EspnScoreboardResponse = {
  leagues?: EspnLeague[];
  events?: EspnEvent[];
};

export type EspnLeague = {
  id?: string;
  name?: string;
  abbreviation?: string;
  slug?: string;
  season?: {
    year?: number;
    displayName?: string;
    type?: {
      id?: string;
      name?: string;
      abbreviation?: string;
    };
  };
  calendar?: unknown[];
};

export type EspnEvent = {
  id: string;
  uid?: string;
  date?: string;
  name?: string;
  shortName?: string;
  season?: {
    year?: number;
    type?: number;
    slug?: string;
  };
  competitions?: EspnCompetition[];
  status?: EspnStatus;
};

export type EspnCompetition = {
  id?: string;
  date?: string;
  attendance?: number;
  status?: EspnStatus;
  venue?: {
    id?: string;
    fullName?: string;
    displayName?: string;
    address?: {
      city?: string;
      country?: string;
    };
  };
  competitors?: EspnCompetitor[];
  details?: EspnGameDetail[];
  headlines?: { description?: string; shortLinkText?: string; type?: string }[];
};

export type EspnStatus = {
  clock?: number;
  displayClock?: string;
  period?: number;
  type?: {
    id?: string;
    name?: string;
    state?: "pre" | "in" | "post" | string;
    completed?: boolean;
    description?: string;
    detail?: string;
    shortDetail?: string;
  };
};

export type EspnCompetitor = {
  id?: string;
  homeAway?: "home" | "away" | string;
  winner?: boolean;
  score?: string;
  team?: {
    id?: string;
    abbreviation?: string;
    displayName?: string;
    shortDisplayName?: string;
    name?: string;
    location?: string;
    logo?: string;
  };
  statistics?: { name?: string; displayValue?: string }[];
};

export type EspnGameDetail = {
  type?: { id?: string; text?: string };
  clock?: { value?: number; displayValue?: string };
  team?: { id?: string };
  scoreValue?: number;
  scoringPlay?: boolean;
  redCard?: boolean;
  yellowCard?: boolean;
  penaltyKick?: boolean;
  ownGoal?: boolean;
  shootout?: boolean;
  athletesInvolved?: {
    id?: string;
    displayName?: string;
    shortName?: string;
    fullName?: string;
    team?: { id?: string };
  }[];
};

export type WorldCupTeamResult = {
  espnTeamId: string | null;
  fifaCode: string | null;
  displayName: string;
  homeAway: "home" | "away" | string | null;
  score: number | null;
  winner: boolean;
  goalsFor: number;
  goalsAgainst: number;
  redCards: number;
  penaltyShootoutWin: boolean;
};

export type WorldCupMatch = {
  eventId: string;
  date: string | null;
  name: string;
  shortName: string;
  stage: string | null;
  completed: boolean;
  status: {
    state: string | null;
    description: string | null;
    detail: string | null;
  };
  venue: {
    name: string | null;
    city: string | null;
    country: string | null;
  };
  teams: WorldCupTeamResult[];
  goals: EspnGameDetail[];
  redCards: EspnGameDetail[];
  headline: string | null;
};

export class EspnClient {
  private readonly league: string;
  private readonly siteBaseUrl: string;
  readonly coreV2BaseUrl: string;
  readonly coreV3BaseUrl: string;
  private readonly fetchImpl: FetchLike;

  constructor(options: EspnClientOptions = {}) {
    this.league = options.league ?? FIFA_WORLD_CUP_LEAGUE;
    this.siteBaseUrl = stripTrailingSlash(
      options.siteBaseUrl ?? ESPN_SOCCER_SITE_BASE_URL
    );
    this.coreV2BaseUrl = stripTrailingSlash(
      options.coreV2BaseUrl ?? ESPN_SOCCER_CORE_V2_BASE_URL
    );
    this.coreV3BaseUrl = stripTrailingSlash(
      options.coreV3BaseUrl ?? ESPN_SOCCER_CORE_V3_BASE_URL
    );
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  async getScoreboard(
    params: EspnScoreboardParams = {}
  ): Promise<EspnScoreboardResponse> {
    return this.getJson<EspnScoreboardResponse>(
      this.siteUrl("scoreboard", scoreboardSearchParams(params))
    );
  }

  async getMatches(params: EspnScoreboardParams = {}): Promise<WorldCupMatch[]> {
    const scoreboard = await this.getScoreboard(params);
    return (scoreboard.events ?? []).map(normalizeEvent);
  }

  async getMatchesForDate(date: string | Date): Promise<WorldCupMatch[]> {
    return this.getMatches({ dates: date });
  }

  async getMatchesForDateRange(
    start: string | Date,
    end: string | Date
  ): Promise<WorldCupMatch[]> {
    return this.getMatches({ dates: { start, end } });
  }

  async getCompletedMatches(
    params: EspnScoreboardParams = {}
  ): Promise<WorldCupMatch[]> {
    const matches = await this.getMatches(params);
    return matches.filter((match) => match.completed);
  }

  async getEventSummary(eventId: string): Promise<unknown> {
    return this.getJson<unknown>(
      this.siteUrl("summary", new URLSearchParams({ event: eventId }))
    );
  }

  private siteUrl(path: string, searchParams?: URLSearchParams): string {
    const url = new URL(`${this.siteBaseUrl}/${this.league}/${path}`);
    searchParams?.forEach((value, key) => url.searchParams.set(key, value));
    return url.toString();
  }

  private async getJson<T>(url: string): Promise<T> {
    const response = await this.fetchImpl(url);

    if (!response.ok) {
      throw new Error(
        `ESPN request failed (${response.status} ${response.statusText}): ${url}`
      );
    }

    return response.json() as Promise<T>;
  }
}

export function normalizeEvent(event: EspnEvent): WorldCupMatch {
  const competition = event.competitions?.[0];
  const competitors = competition?.competitors ?? [];
  const details = competition?.details ?? [];
  const teams = competitors.map((competitor) =>
    normalizeCompetitor(competitor, competitors, details)
  );
  const status = competition?.status ?? event.status;
  const venue = competition?.venue;
  const headline = competition?.headlines?.[0];

  return {
    eventId: event.id,
    date: competition?.date ?? event.date ?? null,
    name: event.name ?? "",
    shortName: event.shortName ?? "",
    stage: event.season?.slug ?? null,
    completed: status?.type?.completed === true,
    status: {
      state: status?.type?.state ?? null,
      description: status?.type?.description ?? null,
      detail: status?.type?.detail ?? null,
    },
    venue: {
      name: venue?.fullName ?? venue?.displayName ?? null,
      city: venue?.address?.city ?? null,
      country: venue?.address?.country ?? null,
    },
    teams,
    goals: details.filter((detail) => detail.scoringPlay === true),
    redCards: details.filter((detail) => detail.redCard === true),
    headline: headline?.description ?? headline?.shortLinkText ?? null,
  };
}

function normalizeCompetitor(
  competitor: EspnCompetitor,
  allCompetitors: EspnCompetitor[],
  details: EspnGameDetail[]
): WorldCupTeamResult {
  const score = parseScore(competitor.score);
  const opponent = allCompetitors.find((item) => item.id !== competitor.id);
  const opponentScore = parseScore(opponent?.score);
  const teamId = competitor.team?.id ?? competitor.id ?? null;

  return {
    espnTeamId: teamId,
    fifaCode: competitor.team?.abbreviation ?? null,
    displayName:
      competitor.team?.displayName ??
      competitor.team?.shortDisplayName ??
      competitor.team?.name ??
      "",
    homeAway: competitor.homeAway ?? null,
    score,
    winner: competitor.winner === true,
    goalsFor: score ?? 0,
    goalsAgainst: opponentScore ?? 0,
    redCards: teamId
      ? details.filter((detail) => detail.redCard === true && detail.team?.id === teamId)
          .length
      : 0,
    penaltyShootoutWin:
      competitor.winner === true &&
      details.some((detail) => detail.shootout === true),
  };
}

function scoreboardSearchParams(params: EspnScoreboardParams): URLSearchParams {
  const searchParams = new URLSearchParams();

  if (params.dates !== undefined) {
    searchParams.set("dates", formatDatesParam(params.dates));
  }

  if (params.limit !== undefined) {
    searchParams.set("limit", String(params.limit));
  }

  if (params.seasontype !== undefined) {
    searchParams.set("seasontype", String(params.seasontype));
  }

  return searchParams;
}

function formatDatesParam(
  dates: string | Date | { start: string | Date; end: string | Date }
): string {
  if (typeof dates === "object" && !(dates instanceof Date)) {
    return `${formatEspnDate(dates.start)}-${formatEspnDate(dates.end)}`;
  }

  return formatEspnDate(dates);
}

export function formatEspnDate(date: string | Date): string {
  if (typeof date === "string") {
    return date.replaceAll("-", "");
  }

  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}${month}${day}`;
}

function parseScore(score: string | undefined): number | null {
  if (score === undefined || score === "") {
    return null;
  }

  const parsed = Number(score);
  return Number.isFinite(parsed) ? parsed : null;
}

function stripTrailingSlash(value: string): string {
  return value.replace(/\/$/, "");
}

import leaderboardData from "../leaderboard.json";
import matchesData from "../matches.json";
import scheduleData from "../schedule.json";
import {
  rankParticipants,
  rankTeams,
  LeaderboardData,
  ParticipantStanding,
  TeamStanding,
} from "./services/leaderboard";
import { MatchesData, StoredMatch } from "./services/matches";
import { ScheduleData, ScheduleMatch } from "./services/schedule";
import { SCORING_VALUES, getTopScorers, TopScorer, LeaderboardTeamRow } from "./services/scoring";
import "./styles.css";

type MetricKey =
  | "wins"
  | "losses"
  | "red_cards"
  | "goals_against"
  | "zero_group_points"
  | "golden_boot"
  | "golden_ball"
  | "round_of_32"
  | "most_goals_against"
  | "most_gpg"
  | "pen_wins";

const metricLabels: Array<[MetricKey, string]> = [
  ["wins", "Wins"],
  ["losses", "Losses"],
  ["red_cards", "Reds"],
  ["goals_against", "GA"],
  ["zero_group_points", "Zero group pts"],
  ["pen_wins", "Pens"],
  ["golden_ball", "Golden Ball"],
  ["golden_boot", "Golden Boot"],
  ["round_of_32", "Round of 32"],
  ["most_goals_against", "Most GA"],
  ["most_gpg", "Most GPG"],
];

const data = leaderboardData as LeaderboardData;
const matches = matchesData as MatchesData;
const schedule = scheduleData as ScheduleData;
const participantStandings = rankParticipants(data.leaderboard);
const teamStandings = rankTeams(data.leaderboard);
const todaysGames = getTodaysGames(schedule.matches);
const topScorers = getTopScorers(matches);
const completedMatchesByEventId = new Map(
  matches.matches.map((match) => [match.eventId, match])
);

document.querySelector<HTMLDivElement>("#app")!.innerHTML = `
  <section class="page-shell">
    <header class="app-header">
      <div>
        <p class="eyebrow">WC 2026 Sweep</p>
        <h1>Leaderboards</h1>
      </div>
      <div class="status-strip" aria-label="Leaderboard status">
        <span>${data.leaderboard.length} players</span>
        <span>${teamStandings.length} teams</span>
        <span>${formatUpdated(data.last_updated)}</span>
      </div>
    </header>

    <section class="summary-grid">
      <section class="panel" aria-labelledby="today-heading">
        <div class="panel-header compact">
          <div>
            <h2 id="today-heading">Today’s Games</h2>
            <p>${formatTodayLabel()}</p>
          </div>
        </div>
        <div class="fixture-list">
          ${renderTodaysGames(todaysGames)}
        </div>
      </section>

      <section class="panel" aria-labelledby="scorers-heading">
        <div class="panel-header compact">
          <div>
            <h2 id="scorers-heading">Top Scorers</h2>
            <p>${matches.matches.length} completed games stored</p>
          </div>
        </div>
        <div class="scorer-list">
          ${renderTopScorers(topScorers)}
        </div>
      </section>

      <section class="panel scoring-panel" aria-labelledby="scoring-heading">
        <div class="panel-header compact">
          <div>
            <h2 id="scoring-heading">Points System</h2>
            <p>How sweep points are awarded.</p>
          </div>
        </div>
        <div class="scoring-grid">
          ${renderScoringRules()}
        </div>
      </section>
    </section>

    <section class="layout-grid">
      <section class="panel participant-panel" aria-labelledby="participant-heading">
        <div class="panel-header">
          <div>
            <h2 id="participant-heading">Participants</h2>
            <p>Total points across each person’s teams.</p>
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Rank</th>
                <th>Player</th>
                <th>Teams</th>
                <th class="num">Points</th>
              </tr>
            </thead>
            <tbody>
              ${participantStandings.map(renderParticipantRow).join("")}
            </tbody>
          </table>
        </div>
      </section>

      <section class="panel team-panel" aria-labelledby="team-heading">
        <div class="panel-header">
          <div>
            <h2 id="team-heading">Teams</h2>
            <p>Every team ranked by sweep points.</p>
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Rank</th>
                <th>Team</th>
                <th>Owner</th>
                <th class="num">Pts</th>
                <th class="num">MP</th>
                <th class="num">W</th>
                <th class="num">RC</th>
                <th class="num">GF</th>
                <th class="num">GA</th>
              </tr>
            </thead>
            <tbody>
              ${teamStandings.map(renderTeamRow).join("")}
            </tbody>
          </table>
        </div>
      </section>
    </section>
  </section>
`;

function renderParticipantRow(row: ParticipantStanding): string {
  return `
    <tr>
      <td><span class="rank">${row.rank}</span></td>
      <td>
        <strong>${escapeHtml(row.participant)}</strong>
        ${renderMovement(row.movement)}
      </td>
      <td>
        <div class="team-chips">
          ${row.teams.map((team) => `<span>${escapeHtml(team.fifa_code)}</span>`).join("")}
        </div>
      </td>
      <td class="num points">${row.computedPoints}</td>
    </tr>
  `;
}

function renderTeamRow(row: TeamStanding): string {
  return `
    <tr>
      <td><span class="rank">${row.rank}</span></td>
      <td>
        <div class="team-cell">
          ${renderTeamLogo(row)}
          <div>
            <div class="team-name">
              <strong>${escapeHtml(row.country)}</strong>
              <span>${escapeHtml(row.fifa_code)}</span>
            </div>
            ${renderMetrics(row)}
          </div>
        </div>
      </td>
      <td>${escapeHtml(row.participant)}</td>
      <td class="num points">${row.points}</td>
      <td class="num">${row.matches_played}</td>
      <td class="num">${row.wins}</td>
      <td class="num">${row.red_cards}</td>
      <td class="num">${row.goals_for}</td>
      <td class="num">${row.goals_against}</td>
    </tr>
  `;
}

function renderTeamLogo(team: LeaderboardTeamRow): string {
  const fallback = escapeHtml(team.fifa_code.slice(0, 3));

  if (!team.logo) {
    return `<span class="team-logo fallback">${fallback}</span>`;
  }

  return `
    <span class="team-logo">
      <img src="${escapeHtml(team.logo)}" alt="" loading="lazy" />
    </span>
  `;
}

function renderMetrics(team: LeaderboardTeamRow): string {
  const activeMetrics = metricLabels.filter(([key]) => metricValue(team, key) > 0);

  if (activeMetrics.length === 0) {
    return "";
  }

  return `
    <div class="metric-row">
      ${activeMetrics
        .map(([key, label]) => `<span>${label}: ${metricValue(team, key)}</span>`)
        .join("")}
    </div>
  `;
}

function getTodaysGames(games: ScheduleMatch[]): ScheduleMatch[] {
  const todayKey = dateKey(new Date());

  return games
    .filter((game) => dateKey(new Date(game.kickoff)) === todayKey)
    .sort((a, b) => a.kickoff.localeCompare(b.kickoff));
}

function renderTodaysGames(games: ScheduleMatch[]): string {
  if (games.length === 0) {
    return `<p class="empty-state">No games today.</p>`;
  }

  return games.map(renderFixture).join("");
}

function renderFixture(game: ScheduleMatch): string {
  const [home, away] = game.teams;
  const completedMatch = completedMatchesByEventId.get(game.event_id);

  return `
    <article class="fixture ${completedMatch ? "completed" : ""}">
      <time datetime="${escapeHtml(game.kickoff)}">${formatKickoff(game.kickoff)}</time>
      <div class="fixture-teams">
        <strong>${escapeHtml(home?.country ?? "TBC")}</strong>
        <span>v</span>
        <strong>${escapeHtml(away?.country ?? "TBC")}</strong>
      </div>
      ${completedMatch ? renderFixtureScore(game, completedMatch) : ""}
      <span class="stage-pill">${escapeHtml(formatStage(game.stage))}</span>
    </article>
  `;
}

function renderFixtureScore(
  game: ScheduleMatch,
  completedMatch: StoredMatch
): string {
  const [home, away] = game.teams;
  const homeScore = scoreForTeam(completedMatch, home?.fifa_code ?? null);
  const awayScore = scoreForTeam(completedMatch, away?.fifa_code ?? null);

  return `
    <div class="fixture-score" aria-label="Final score">
      <strong>${formatScore(homeScore)}</strong>
      <span>-</span>
      <strong>${formatScore(awayScore)}</strong>
      <em>FT</em>
    </div>
  `;
}

function renderTopScorers(scorers: TopScorer[]): string {
  if (scorers.length === 0) {
    return `<p class="empty-state">Awaiting scorer data.</p>`;
  }

  return scorers
    .map(
      (scorer, index) => `
        <article class="scorer">
          <span class="rank small">${index + 1}</span>
          <div>
            <strong>${escapeHtml(scorer.player)}</strong>
            <span>${escapeHtml(scorer.team)}</span>
          </div>
          <strong class="goal-count">${scorer.goals}</strong>
        </article>
      `
    )
    .join("");
}

function renderScoringRules(): string {
  const rules = [
    ["Win", `+${SCORING_VALUES.win}`],
    ["Red card", `+${SCORING_VALUES.redCard} each`],
    ["Penalty shootout win", `+${SCORING_VALUES.penaltyShootoutWin}`],
    ["World Cup winner", `+${SCORING_VALUES.worldCupWinner}`],
    ["Zero group points", `+${SCORING_VALUES.zeroGroupPoints}`],
    ["Makes Round of 32", `+${SCORING_VALUES.roundOf32}`],
    ["Most goals against", `+${SCORING_VALUES.mostGoalsAgainst}`],
    ["Most goals per game", `+${SCORING_VALUES.mostGoalsPerGame}`],
    ["Top scorer", `+${SCORING_VALUES.topScorer}`],
    ["Golden Ball", `+${SCORING_VALUES.goldenBall}`],
  ];

  return rules
    .map(
      ([label, points]) => `
        <div class="scoring-rule">
          <span>${escapeHtml(label)}</span>
          <strong>${escapeHtml(points)}</strong>
        </div>
      `
    )
    .join("");
}

function renderMovement(movement: number): string {
  if (movement === 0) {
    return `<span class="movement neutral">No change</span>`;
  }

  const direction = movement > 0 ? "up" : "down";
  const sign = movement > 0 ? "+" : "";
  return `<span class="movement ${direction}">${sign}${movement}</span>`;
}

function metricValue(team: LeaderboardTeamRow, key: MetricKey): number {
  return team[key] ?? 0;
}

function formatUpdated(value: string | null | undefined): string {
  if (!value) {
    return "Awaiting first update";
  }

  return `Updated ${new Intl.DateTimeFormat("en-IE", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value))}`;
}

function formatTodayLabel(): string {
  return new Intl.DateTimeFormat("en-IE", {
    weekday: "long",
    day: "numeric",
    month: "short",
    timeZone: "Europe/Dublin",
  }).format(new Date());
}

function formatKickoff(value: string): string {
  return new Intl.DateTimeFormat("en-IE", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Dublin",
  }).format(new Date(value));
}

function formatScore(value: number | null | undefined): string {
  return value === null || value === undefined ? "-" : String(value);
}

function scoreForTeam(
  match: StoredMatch,
  fifaCode: string | null
): number | null {
  if (!fifaCode) {
    return null;
  }

  return (
    match.teams.find((team) => team.fifaCode === fifaCode)?.score ?? null
  );
}

function formatStage(value: string | null): string {
  if (!value) {
    return "Stage TBC";
  }

  return value
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function dateKey(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "Europe/Dublin",
  }).format(date);
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

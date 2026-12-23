const fs = require("fs");

const RANKINGS_URL = "https://fantasia.ms/rankings";
const STATS_URL = "https://fantasiastats.win/api/player/";

const ACTION_ID = "406c342766703ed52506458681f002cc544df0e354";

const LIMIT = 100;
const RANKINGS_DELAY_MS = 1000;
const REQUEST_INTERVAL_MS = 250;
const CONCURRENCY = 4;
const MAX_RETRIES = 3;
const CHART_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

const PERIODS = {
  "12h": 12 * 60 * 60 * 1000,
  "24h": 24 * 60 * 60 * 1000,
  "7d": 7 * 24 * 60 * 60 * 1000,
  "30d": 30 * 24 * 60 * 60 * 1000,
  "all": null
};

const sleep = ms =>
  new Promise(resolve => setTimeout(resolve, ms));

let nextRequestTime = 0;

async function paceRequest() {
  const now = Date.now();
  const wait = Math.max(0, nextRequestTime - now);

  nextRequestTime =
    Math.max(now, nextRequestTime) + REQUEST_INTERVAL_MS;

  if (wait > 0) {
    await sleep(wait);
  }
}

/* =========================================
   OFFICIAL RANKINGS
========================================= */

async function getRankingPage(page) {
  const payload = [{
    page,
    search: "",
    job: "all",
    limit: LIMIT,
    sortBy: "level"
  }];

  const response = await fetch(RANKINGS_URL, {
    method: "POST",
    headers: {
      "Next-Action": ACTION_ID,
      "Accept": "text/x-component",
      "Content-Type": "text/plain;charset=UTF-8"
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(30000)
  });

  if (!response.ok) {
    throw new Error(
      `Rankings page ${page}: HTTP ${response.status}`
    );
  }

  const body = await response.text();

  const dataLine = body
    .split("\n")
    .find(line => line.startsWith("1:"));

  if (!dataLine) {
    throw new Error(
      `Could not find rankings data on page ${page}`
    );
  }

  return JSON.parse(dataLine.slice(2));
}

async function collectRankings() {
  console.log("Fetching official rankings...");

  const firstPage = await getRankingPage(1);

  const totalPages = firstPage.totalPages;
  const rankings = [...firstPage.rankings];

  console.log("Total players:", firstPage.totalPlayers);
  console.log("Total pages:", totalPages);

  for (let page = 2; page <= totalPages; page++) {
    await sleep(RANKINGS_DELAY_MS);

    const result = await getRankingPage(page);

    rankings.push(...result.rankings);

    if (page % 20 === 0 || page === totalPages) {
      console.log(
        `Rankings pages collected: ${page}/${totalPages}`
      );
    }
  }

  const uniqueNames = [
    ...new Set(
      rankings
        .map(player => String(player.name || "").trim())
        .filter(Boolean)
    )
  ];

  console.log("Unique character names:", uniqueNames.length);

  return {
    rankings,
    uniqueNames,
    totalPlayers: firstPage.totalPlayers,
    totalPages
  };
}

/* =========================================
   STATS.WIN HISTORY
========================================= */

function parseTimestamp(value) {
  if (!value) return NaN;

  const timestamp = String(value);

  if (timestamp.includes("_")) {
    const iso = timestamp
      .replace("_", "T")
      .replace(/-(\d{2})-(\d{2})$/, ":$1:$2") + "Z";

    return Date.parse(iso);
  }

  return Date.parse(timestamp);
}

function numericValue(value) {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  const result = Number(value);

  return Number.isFinite(result) ? result : null;
}

function calculateDifference(current, previous) {
  if (current === null || previous === null) {
    return null;
  }

  return current - previous;
}

function findClosestPoint(points, targetTime, tolerance) {
  let closest = null;
  let smallestDifference = Infinity;

  for (const point of points) {
    const difference = Math.abs(point.time - targetTime);

    if (difference < smallestDifference) {
      smallestDifference = difference;
      closest = point;
    }
  }

  if (!closest || smallestDifference > tolerance) {
    return null;
  }

  return closest;
}

function extractValues(point) {
  return {
    rank: numericValue(point.rank),
    level: numericValue(point.level),
    fame: numericValue(point.fame),
    quests: numericValue(point.quests),
    cards: numericValue(point.cards)
  };
}

function calculatePlayerHistory(data) {
  const points = (data.data_points || [])
    .map(point => ({
      ...point,
      time: parseTimestamp(point.timestamp)
    }))
    .filter(point => Number.isFinite(point.time))
    .sort((a, b) => a.time - b.time);

  if (!points.length) {
    return null;
  }

  const latest = points[points.length - 1];

  // The API's top level fields are its current snapshot. Historical points
  // can lag behind this snapshot, so use the top level values for current
  // level, rank, fame, quests and cards.
  const current = {
    rank: numericValue(data.rank) ?? numericValue(latest.rank),
    level: numericValue(data.level) ?? numericValue(latest.level),
    fame: numericValue(data.fame) ?? numericValue(latest.fame),
    quests: numericValue(data.quests) ?? numericValue(latest.quests),
    cards: numericValue(data.cards) ?? numericValue(latest.cards)
  };

  // FantasiaStats.win does not expose exact EXP within the current level.
  // Estimate it by summing recorded gains since the latest observed level
  // change. Keep the API's total_exp_gained separately as tracked lifetime
  // EXP, rather than incorrectly using it as current in-level EXP.
  let levelStartIndex = points.length - 1;
  while (
    levelStartIndex > 0 &&
    Number(points[levelStartIndex - 1].level) === Number(latest.level)
  ) {
    levelStartIndex--;
  }
  let currentLevelExpEstimate = 0;
  if (Number(latest.level) === Number(current.level)) {
    for (let i = levelStartIndex; i < points.length; i++) {
      const gained = numericValue(points[i].exp_gained);
      if (gained !== null && gained > 0) currentLevelExpEstimate += gained;
    }
    current.exp = Math.floor(currentLevelExpEstimate);
    current.expIsEstimate = true;
  } else {
    current.exp = null;
    current.expIsEstimate = false;
  }
  current.totalExpGained = numericValue(data.total_exp_gained);

  const changes = {};

  for (const [period, duration] of Object.entries(PERIODS)) {
    let previous;

    if (duration === null) {
      previous = points[0];
    } else {
      const targetTime = latest.time - duration;

      const tolerance =
        duration <= 24 * 60 * 60 * 1000
          ? 18 * 60 * 60 * 1000
          : 24 * 60 * 60 * 1000;

      previous = findClosestPoint(
        points,
        targetTime,
        tolerance
      );
    }

    // If a character's history began inside the selected window, use the
    // first available point rather than returning an empty comparison.
    if (!previous && points[0].time > latest.time - (duration || 0)) {
      previous = points[0];
    }

    // EXP gain is measured independently from the stat baseline, using
    // snapshot timestamps. A missing baseline must not remove EXP from the
    // job leaderboards.
    const expCutoff = duration === null ? -Infinity : latest.time - duration;
    const recordedExperience = points.reduce((sum, point) => {
      if (point.time <= expCutoff || point.time > latest.time) return sum;
      const gained = numericValue(point.exp_gained);
      return sum + (gained !== null && gained > 0 ? gained : 0);
    }, 0);
    const experience = duration === null
      ? (numericValue(data.total_exp_gained) ?? recordedExperience)
      : recordedExperience;

    if (!previous) {
      changes[period] = {
        rank: null,
        level: null,
        fame: null,
        quests: null,
        cards: null,
        experience: Math.floor(experience)
      };
      continue;
    }

    const oldValues = extractValues(previous);
    changes[period] = {
      rank: calculateDifference(current.rank, oldValues.rank),
      level: calculateDifference(current.level, oldValues.level),
      fame: calculateDifference(current.fame, oldValues.fame),
      quests: calculateDifference(current.quests, oldValues.quests),
      cards: calculateDifference(current.cards, oldValues.cards),
      experience: Math.floor(experience)
    };
  }

  /*
    Store only the most recent 30 days for profile charts.
    Each point is a compact array:
    [Unix timestamp, level, exp_gained, rank]

    This keeps player-history.json much smaller than saving
    every original API field for every character.
  */
  const chartCutoff = latest.time - CHART_WINDOW_MS;

  const chartPoints = points
    .filter(point => point.time >= chartCutoff)
    .map(point => [
      Math.floor(point.time / 1000),
      numericValue(point.level),
      numericValue(point.exp_gained),
      numericValue(point.rank)
    ]);

  return {
    current,
    changes,
    totalExpGained: numericValue(data.total_exp_gained),
    avgExpPerDay: numericValue(data.avg_exp_per_day),
    levelsGained: numericValue(data.levels_gained),
    daysTracked: numericValue(data.days_tracked),
    firstSeen: data.first_seen || points[0].timestamp,
    lastActive: data.last_active || null,
    lastHistoryPoint: latest.timestamp,
    historyPoints: points.length,
    chartPoints
  };
}

async function fetchPlayerHistory(name) {
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    await paceRequest();

    try {
      const response = await fetch(
        STATS_URL + encodeURIComponent(name),
        {
          signal: AbortSignal.timeout(20000)
        }
      );

      if (response.status === 404) {
        return { status: "missing" };
      }

      if (response.status === 429 || response.status >= 500) {
        const retryAfter = Number(
          response.headers.get("retry-after") || 0
        );

        if (attempt < MAX_RETRIES) {
          const delay = retryAfter > 0
            ? retryAfter * 1000
            : attempt * 5000;

          console.log(
            `${name}: HTTP ${response.status}, retrying in ${delay}ms`
          );

          await sleep(delay);
          continue;
        }

        return {
          status: "failed",
          error: `HTTP ${response.status}`
        };
      }

      if (!response.ok) {
        return {
          status: "failed",
          error: `HTTP ${response.status}`
        };
      }

      const data = await response.json();

      const history = calculatePlayerHistory(data);

      if (!history) {
        return { status: "empty" };
      }

      return {
        status: "success",
        history
      };

    } catch (error) {
      if (attempt === MAX_RETRIES) {
        return {
          status: "failed",
          error: error.message
        };
      }

      await sleep(attempt * 3000);
    }
  }

  return { status: "failed", error: "Maximum retries reached" };
}

/* =========================================
   PROCESS ALL CHARACTERS
========================================= */

async function collectPlayerHistories(names) {
  const players = {};

  let nextIndex = 0;
  let successful = 0;
  let missing = 0;
  let empty = 0;
  let failed = 0;

  console.log(
    `Starting Stats.win collection for ${names.length} characters...`
  );

  async function worker() {
    while (true) {
      const index = nextIndex++;

      if (index >= names.length) {
        return;
      }

      const name = names[index];

      const result = await fetchPlayerHistory(name);

      if (result.status === "success") {
        players[name] = result.history;
        successful++;
      } else if (result.status === "missing") {
        missing++;
      } else if (result.status === "empty") {
        empty++;
      } else {
        failed++;
        console.log(`${name}: ${result.error}`);
      }

      const completed = index + 1;

      if (completed % 100 === 0 || completed === names.length) {
        console.log(
          `History progress: ${completed}/${names.length} | ` +
          `Success: ${successful} | Missing: ${missing} | ` +
          `Empty: ${empty} | Failed: ${failed}`
        );
      }
    }
  }

  await Promise.all(
    Array.from(
      { length: CONCURRENCY },
      () => worker()
    )
  );

  return {
    players,
    successful,
    missing,
    empty,
    failed
  };
}

/* =========================================
   OFFICIAL RANKING SNAPSHOT COMPARISON
========================================= */

function readPreviousRankings() {
  try {
    if (!fs.existsSync("data.json")) return null;
    const previous = JSON.parse(fs.readFileSync("data.json", "utf8"));
    if (!Array.isArray(previous.rankings) || !previous.rankings.length) return null;
    return previous;
  } catch (error) {
    console.log("Previous ranking snapshot could not be read:", error.message);
    return null;
  }
}

function buildRankingActivity(previousSnapshot, currentRankings, updatedAt) {
  if (!previousSnapshot || !Array.isArray(previousSnapshot.rankings)) {
    return {
      updatedAt,
      previousUpdatedAt: null,
      source: "fantasia.ms/rankings",
      totalEvents: 0,
      events: []
    };
  }

  const previousByName = new Map(
    previousSnapshot.rankings.map(player => [
      String(player.name || "").trim().toLowerCase(), player
    ]).filter(([name]) => name)
  );
  const events = [];
  const currentNames = new Set(
    currentRankings.map(player => String(player.name || "").trim().toLowerCase()).filter(Boolean)
  );

  for (const player of currentRankings) {
    const name = String(player.name || "").trim();
    if (!name) continue;

    const previous = previousByName.get(name.toLowerCase());
    const newRank = numericValue(player.rank);
    const newLevel = numericValue(player.level);

    if (!previous) {
      events.push({
        name,
        job: player.job,
        jobName: player.job_name || player.jobName || "",
        isNew: true,
        oldRank: null,
        newRank,
        oldLevel: null,
        newLevel,
        levelChange: 0,
        rankChange: 0,
        priority: 100000
      });
      continue;
    }

    const oldRank = numericValue(previous.rank);
    const oldLevel = numericValue(previous.level);
    const rankChange = oldRank !== null && newRank !== null ? oldRank - newRank : 0;
    const levelChange = oldLevel !== null && newLevel !== null ? newLevel - oldLevel : 0;
    const oldJob = previous.job ?? previous.job_id ?? null;
    const newJob = player.job ?? player.job_id ?? null;
    const jobChanged = oldJob !== null && newJob !== null && String(oldJob) !== String(newJob);

    if (rankChange === 0 && levelChange <= 0 && !jobChanged) continue;

    events.push({
      name,
      job: newJob,
      jobName: player.job_name || player.jobName || "",
      isNew: false,
      oldRank,
      newRank,
      oldLevel,
      newLevel,
      levelChange: Math.max(0, levelChange),
      rankChange,
      jobChanged,
      priority: (levelChange > 0 ? 10000 + levelChange * 100 : 0) + Math.abs(rankChange)
    });
  }

  for (const previous of previousSnapshot.rankings) {
    const name = String(previous.name || "").trim();
    if (!name || currentNames.has(name.toLowerCase())) continue;
    events.push({
      name,
      job: previous.job ?? previous.job_id ?? null,
      jobName: previous.job_name || previous.jobName || "",
      isNew: false,
      isRemoved: true,
      oldRank: numericValue(previous.rank),
      newRank: null,
      oldLevel: numericValue(previous.level),
      newLevel: null,
      levelChange: 0,
      rankChange: 0,
      priority: 50000
    });
  }

  events.sort((a, b) => b.priority - a.priority || a.name.localeCompare(b.name));

  return {
    updatedAt,
    previousUpdatedAt: previousSnapshot.lastUpdated || null,
    source: "fantasia.ms/rankings",
    totalEvents: events.length,
    events: events.slice(0, 80)
  };
}

/* =========================================
   SAVE DATA
========================================= */

async function main() {
  const started = Date.now();
  const previousRankingSnapshot = readPreviousRankings();

  console.log("=================================");
  console.log("FTNS RANKINGS + STATS.WIN UPDATE");
  console.log("=================================");

  const {
    rankings,
    uniqueNames,
    totalPlayers,
    totalPages
  } = await collectRankings();

  const rankingTimestamp = new Date().toISOString();
  const rankingActivity = buildRankingActivity(
    previousRankingSnapshot,
    rankings,
    rankingTimestamp
  );

  fs.writeFileSync(
    "activity-feed.json",
    JSON.stringify(rankingActivity, null, 2)
  );

  console.log(
    `Official ranking changes detected: ${rankingActivity.totalEvents}`
  );

  fs.writeFileSync(
    "data.json",
    JSON.stringify({
      lastUpdated: rankingTimestamp,
      totalPlayers,
      totalPages,
      rankings
    }, null, 2)
  );

  console.log("Official rankings saved.");

  const result = await collectPlayerHistories(uniqueNames);

  const historyOutput = {
    lastUpdated: new Date().toISOString(),
    source: "fantasiastats.win",
    totalCharacters: uniqueNames.length,
    successful: result.successful,
    missing: result.missing,
    empty: result.empty,
    failed: result.failed,
    periods: Object.keys(PERIODS),
    chartWindowDays: 30,
    chartPointFormat: [
      "unix_timestamp",
      "level",
      "exp_gained",
      "rank"
    ],
    players: result.players
  };

  fs.writeFileSync(
    "player-history.json",
    JSON.stringify(historyOutput)
  );

  const elapsedMinutes = (
    (Date.now() - started) / 60000
  ).toFixed(1);

  console.log("=================================");
  console.log("COLLECTION COMPLETE");
  console.log("Characters:", uniqueNames.length);
  console.log("Successful histories:", result.successful);
  console.log("Missing profiles:", result.missing);
  console.log("Empty histories:", result.empty);
  console.log("Failed requests:", result.failed);
  console.log("Time taken:", elapsedMinutes, "minutes");
  console.log("Saved: data.json");
  console.log("Saved: player-history.json");
  console.log("Saved: activity-feed.json");
  console.log("Chart history window: 30 days");
  console.log("=================================");
}

main().catch(error => {
  console.error("Collection failed:", error);
  process.exit(1);
});

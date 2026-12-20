
const fs = require("fs");

const URL = "https://fantasia.ms/rankings";
const ACTION_ID = "406c342766703ed52506458681f002cc544df0e354";

const LIMIT = 100;
const DELAY_MS = 1000;
const HISTORY_DAYS = 31;

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function getPage(page) {
  const payload = [{
    page,
    search: "",
    job: "all",
    limit: LIMIT,
    sortBy: "level"
  }];

  const response = await fetch(URL, {
    method: "POST",
    headers: {
      "Next-Action": ACTION_ID,
      "Accept": "text/x-component",
      "Content-Type": "text/plain;charset=UTF-8"
    },
    body: JSON.stringify(payload)
  });

  if (!response.ok) {
    throw new Error(`Page ${page}: HTTP ${response.status}`);
  }

  const body = await response.text();
  const dataLine = body
    .split("\n")
    .find(line => line.startsWith("1:"));

  if (!dataLine) {
    throw new Error(`Could not find rankings data on page ${page}`);
  }

  return JSON.parse(dataLine.slice(2));
}

function compactSnapshot(rankings, timestamp) {
  return {
    timestamp,
    players: rankings.map(player => [
      String(player.name || ""),
      Number(player.rank || 0),
      Number(player.job || player.job_name || 0),
      Number(player.level || 0),
      Number(player.fame || 0),
      Number(player.quests || 0),
      Number(player.cards || 0)
    ])
  };
}

function loadHistory() {
  if (!fs.existsSync("history.json")) {
    return {
      baseline: null,
      snapshots: []
    };
  }

  try {
    const history = JSON.parse(
      fs.readFileSync("history.json", "utf8")
    );

    return {
      baseline: history.baseline || null,
      snapshots: Array.isArray(history.snapshots)
        ? history.snapshots
        : []
    };
  } catch (error) {
    console.error("Could not read history.json:", error);
    throw error;
  }
}

function saveHistory(rankings, timestamp) {
  const history = loadHistory();
  const snapshot = compactSnapshot(rankings, timestamp);

  if (!history.baseline) {
    history.baseline = snapshot;
    console.log("Created initial all-time baseline.");
  }

  history.snapshots.push(snapshot);

  const cutoff =
    Date.now() - HISTORY_DAYS * 24 * 60 * 60 * 1000;

  history.snapshots = history.snapshots.filter(item => {
    return new Date(item.timestamp).getTime() >= cutoff;
  });

  fs.writeFileSync(
    "history.json",
    JSON.stringify(history)
  );

  console.log(
    `Saved history. ${history.snapshots.length} recent snapshots retained.`
  );
}

async function main() {
  console.log("Starting Fantasia rankings collection...");

  const firstPage = await getPage(1);
  const totalPages = firstPage.totalPages;
  const rankings = [...firstPage.rankings];

  console.log(`Total players: ${firstPage.totalPlayers}`);
  console.log(`Pages to collect: ${totalPages}`);

  for (let page = 2; page <= totalPages; page++) {
    await sleep(DELAY_MS);

    const data = await getPage(page);
    rankings.push(...data.rankings);

    console.log(`Collected page ${page}/${totalPages}`);
  }

  const timestamp = new Date().toISOString();

  fs.writeFileSync(
    "data.json",
    JSON.stringify({
      lastUpdated: timestamp,
      totalPlayers: firstPage.totalPlayers,
      totalPages,
      rankings
    }, null, 2)
  );

  saveHistory(rankings, timestamp);

  console.log(`Finished! Collected ${rankings.length} characters.`);
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});


const fs = require("fs");

const URL = "https://fantasia.ms/rankings";
const ACTION_ID = "406c342766703ed52506458681f002cc544df0e354";

const LIMIT = 100;
const DELAY_MS = 1000;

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

async function main() {
  console.log("Starting Fantasia rankings collection...");

  const firstPage = await getPage(1);
  const totalPages = firstPage.totalPages;
  let rankings = [...firstPage.rankings];

  console.log(`Total players: ${firstPage.totalPlayers}`);
  console.log(`Pages to collect: ${totalPages}`);

  for (let page = 2; page <= totalPages; page++) {
    await sleep(DELAY_MS);

    const data = await getPage(page);
    rankings.push(...data.rankings);

    console.log(`Collected page ${page}/${totalPages}`);
  }

  fs.writeFileSync(
    "data.json",
    JSON.stringify({
      lastUpdated: new Date().toISOString(),
      totalPlayers: firstPage.totalPlayers,
      totalPages,
      rankings
    }, null, 2)
  );

  console.log(`Finished! Collected ${rankings.length} characters.`);
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});

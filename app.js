
/* =========================================
   FTNS — FANTASIA OBSERVATORY
   Dashboard + Historical Character Rankings
========================================= */

const DATA = "./data";
const $ = (id) => document.getElementById(id);
let activeProfileName = null;

const number = (value) => {
  const numeric = Number(value || 0);
  const absolute = Math.abs(numeric);
  const compact = (scaled, suffix) => {
    const rounded = Math.round(scaled * 10) / 10;
    return `${Number.isInteger(rounded) ? rounded.toFixed(0) : rounded.toFixed(1)}${suffix}`;
  };

  if (absolute >= 1e12) return compact(numeric / 1e12, "T");
  if (absolute >= 1e9) return compact(numeric / 1e9, "B");
  if (absolute >= 1e6) return compact(numeric / 1e6, "M");
  if (absolute >= 1e3) return compact(numeric / 1e3, "K");
  return numeric.toLocaleString("en-US", { maximumFractionDigits: 2 });
};

const shortNumber = number;

const escapeHTML = (value) =>
  String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);

function setText(id, value) {
  const element = $(id);
  if (element) element.textContent = value;
}

/* =========================================
   STICKY RANKINGS HEADER
========================================= */

function installRankingStickyStyles() {
  const style = document.createElement("style");

  style.textContent = `
    .topbar-right {
      display: flex;
      align-items: center;
      gap: 18px;
      flex-wrap: wrap;
    }

    .sidebar {
      overflow-y: auto;
      overscroll-behavior: contain;
    }

    .sidebar-tools {
      display: grid;
      gap: 12px;
      margin: 22px 14px 18px;
      padding-top: 16px;
      border-top: 1px solid rgba(132,149,179,0.16);
    }

    .sidebar-period-control {
      display: grid;
      gap: 8px;
      min-width: 0;
    }

    .sidebar-tool-label {
      color: var(--muted, #8495b3);
      font-size: 9px;
      font-weight: 800;
      letter-spacing: 0.1em;
      line-height: 1.4;
    }

    .sidebar-period-control select {
      width: 100%;
      min-width: 0;
      padding: 10px 30px 10px 11px;
      border: 1px solid rgba(132,149,179,0.25);
      border-radius: 8px;
      background: #111f35;
      color: var(--text, #edf3ff);
      font: inherit;
      font-size: 12px;
      cursor: pointer;
    }

    .sidebar-clock-card {
      min-width: 0;
      padding: 10px 11px;
      border: 1px solid rgba(132,149,179,0.16);
      border-radius: 9px;
      background: rgba(17,31,53,0.72);
    }

    .sidebar-clock-value {
      margin-top: 6px;
      color: var(--text, #edf3ff);
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 22px;
      font-weight: 700;
      letter-spacing: 0.045em;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }

    .sidebar-clock-value.countdown {
      color: #55d6e8;
      font-size: 20px;
    }

    .sidebar-clock-caption {
      margin-top: 5px;
      color: var(--muted, #8495b3);
      font-size: 10px;
      line-height: 1.45;
    }

    @media (max-width: 760px) {
      .topbar-right { gap: 10px; }
      .sidebar-tools { margin-left: 10px; margin-right: 10px; }
      .sidebar-clock-value { font-size: 18px; }
      .sidebar-clock-value.countdown { font-size: 17px; }
    }

    .leaderboard-panel .leaderboard-heading {
      position: sticky;
      top: 0;
      z-index: 30;
      background: var(--panel);
      padding-top: 12px;
      padding-bottom: 12px;
      margin-bottom: 0;
    }

    .leaderboard-panel .filters {
      position: sticky;
      top: var(--ranking-heading-height, 80px);
      z-index: 29;
      background: var(--panel);
      padding-top: 10px;
      padding-bottom: 12px;
      margin-bottom: 0;
    }

    .leaderboard-panel .filters { display: flex; flex-direction: row; align-items: center; gap: 10px; flex-wrap: nowrap; }
    .leaderboard-panel .player-search-wrap { flex: 1 1 280px; min-width: 180px; }
    .leaderboard-panel #class-filter { flex: 0 1 250px; min-width: 190px; }
    .leaderboard-panel #sort-filter { flex: 0 1 170px; min-width: 150px; }
    .ranking-status { display: inline-flex; align-items: center; gap: 6px; font-size: 10px; font-weight: 800; white-space: nowrap; }
    .ranking-status::before { content: ""; width: 6px; height: 6px; border-radius: 50%; background: currentColor; }
    .ranking-status.active { color: #35d4a0; }
    .ranking-status.semi-active { color: #e7b75b; }
    .ranking-status.inactive, .ranking-status.pending { color: #8495b3; }
    @media (max-width: 760px) {
      .leaderboard-panel .filters { flex-wrap: wrap; }
      .leaderboard-panel .player-search-wrap, .leaderboard-panel #class-filter, .leaderboard-panel #sort-filter { flex: 1 1 100%; width: 100%; }
    }

    .leaderboard-panel .table-wrapper {
      overflow: visible;
    }

    .leaderboard-panel thead th {
      position: sticky;
      top: var(--ranking-table-top, 140px);
      z-index: 28;
      background: #192944;
    }

    .leaderboard-panel tbody tr[data-player-name] {
      cursor: pointer;
    }

    .leaderboard-panel tbody tr[data-player-name]:hover {
      background: rgba(84, 136, 255, 0.08);
    }

    .ranking-delta {
      display: inline-block;
      margin-left: 5px;
      font-size: 0.78em;
      white-space: nowrap;
    }

    .ranking-delta.positive {
      color: #45d6a0;
    }

    .ranking-delta.negative {
      color: #ff7777;
    }

    .ranking-delta.neutral {
      color: #8495b3;
    }
    .ranking-exp-cell { display: flex; flex-direction: column; align-items: flex-start; gap: 3px; white-space: nowrap; }
    .ranking-exp-progress { color: #e8f4ff; font-size: 12px; font-weight: 800; }
    .ranking-exp-progress.muted { color: var(--muted); }
    .ranking-exp-cell .ranking-delta { font-size: 10px; }


    @media (max-width: 760px) {
      .leaderboard-panel .table-wrapper {
        overflow-x: auto;
        overflow-y: visible;
      }
    }

    .progression-stats {
      grid-template-columns: repeat(6, minmax(0, 1fr));
      gap: 14px;
    }

    #activity.dashboard-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 18px;
      align-items: stretch;
    }

    .dashboard-grid.secondary-grid {
      grid-template-columns: minmax(0, 1fr);
    }

    .level-class-filters {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: 5px;
      max-width: 100%;
    }

    .level-class-filters button {
      border: 1px solid rgba(132,149,179,0.22);
      border-radius: 6px;
      padding: 6px 8px;
      background: rgba(17,31,53,0.55);
      color: var(--muted, #8495b3);
      font-size: 9px;
      font-weight: 800;
      letter-spacing: .04em;
      cursor: pointer;
    }

    .level-class-filters button.active {
      color: #fff;
      border-color: rgba(84,136,255,.65);
      background: rgba(84,136,255,.18);
    }

    .job-progression-section { margin: 22px 0; }
    .job-progression-heading { margin-bottom: 14px; }
    .job-progression-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 12px;
    }
    .job-leaderboard { min-width: 0; padding: 16px; }
    .job-leaderboard-title {
      padding-bottom: 11px;
      margin-bottom: 7px;
      border-bottom: 1px solid rgba(132,149,179,.2);
      font-size: 13px;
      font-weight: 900;
      letter-spacing: .1em;
    }
    .tier-one .job-leaderboard-title { color: #9aa9c4; }
    .tier-two .job-leaderboard-title { color: #22c7ed; }
    .tier-three .job-leaderboard-title { color: #9363ff; }
    .tier-four .job-leaderboard-title { color: #f4a62a; }
    .job-leaderboard-list { display: grid; }
    .job-leaderboard-row {
      display: grid;
      grid-template-columns: 17px 22px minmax(0, 1fr) auto;
      align-items: center;
      gap: 7px;
      min-height: 51px;
      padding: 6px 0;
      border-bottom: 1px solid rgba(132,149,179,.1);
    }
    .job-leaderboard-row:last-child { border-bottom: 0; }
    .job-place { color: var(--muted, #8495b3); font-size: 11px; text-align: left; }
    .job-class-icon {
      display: grid;
      place-items: center;
      width: 21px;
      height: 21px;
      border-radius: 5px;
      background: linear-gradient(145deg, rgba(85,150,220,.35), rgba(90,76,180,.35));
      color: #e9f3ff;
      font-size: 12px;
      box-shadow: inset 0 0 0 1px rgba(255,255,255,.12);
    }
    .job-player { min-width: 0; }
    .job-player-name {
      display: block;
      overflow: hidden;
      color: var(--text, #edf3ff);
      font-size: 12px;
      font-weight: 800;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .job-player-meta {
      display: block;
      overflow: hidden;
      color: var(--muted, #8495b3);
      font-size: 10px;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .job-player-gain { display: grid; gap: 3px; color: #35d4a0; font: 11px ui-monospace, SFMono-Regular, Menlo, monospace; text-align: right; white-space: nowrap; }
    .job-player-exp { color: #36c9e8; font-size: 10px; }
    .job-player-empty { padding: 22px 4px; color: var(--muted, #8495b3); font-size: 11px; text-align: center; }
    .ranking-feed-panel { margin-top: 18px; padding: 17px; }
    .ranking-feed-heading { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; margin-bottom: 12px; }
    .ranking-feed-source { color: var(--cyan, #22c7ed); font-size: 9px; font-weight: 800; text-decoration: none; white-space: nowrap; }
    .ranking-feed-source:hover { color: #fff; }
    .ranking-feed-updated { color: var(--muted, #8495b3); font-size: 10px; text-align: right; margin-top: 5px; }
    .ranking-feed-list { display: grid; }
    .ranking-feed-item { display: grid; grid-template-columns: 9px minmax(0,1fr) auto; align-items: center; gap: 11px; padding: 10px 2px; border-bottom: 1px solid rgba(132,149,179,.12); }
    .ranking-feed-item:last-child { border-bottom: 0; }
    .ranking-feed-marker { width: 7px; height: 7px; border-radius: 50%; background: #8495b3; }
    .ranking-feed-item.new .ranking-feed-marker, .ranking-feed-item.level .ranking-feed-marker, .ranking-feed-item.up .ranking-feed-marker { background: #35d4a0; box-shadow: 0 0 9px rgba(53,212,160,.35); }
    .ranking-feed-item.down .ranking-feed-marker { background: #e47d88; }
    .ranking-feed-copy { min-width: 0; }
    .ranking-feed-title { display: flex; align-items: baseline; flex-wrap: wrap; gap: 8px; }
    .ranking-feed-title strong { color: #e8f1ff; font-size: 11px; }
    .ranking-feed-title span { color: var(--muted, #8495b3); font-size: 9px; }
    .ranking-feed-description { margin-top: 3px; color: #9cacc6; font-size: 10px; line-height: 1.5; }
    .ranking-feed-rank { color: #c8d7f0; font: 11px ui-monospace, SFMono-Regular, Menlo, monospace; }
    .ranking-feed-empty { padding: 24px 8px; color: var(--muted, #8495b3); font-size: 11px; text-align: center; }
    @media (max-width: 600px) { .ranking-feed-heading { flex-direction: column; } .ranking-feed-updated { text-align: left; } }

    @media (max-width: 1100px) {
      .progression-stats { grid-template-columns: repeat(3, minmax(0, 1fr)); }
      .level-class-filters { justify-content: flex-start; }
      .job-progression-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }

    @media (max-width: 760px) {
      .progression-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      #activity.dashboard-grid { grid-template-columns: 1fr; }
      .job-progression-grid { grid-template-columns: 1fr; }
    }
  `;

  document.head.appendChild(style);
  updateRankingStickyOffsets();

  window.addEventListener("resize", updateRankingStickyOffsets);
}

function updateRankingStickyOffsets() {
  const panel = document.querySelector(".leaderboard-panel");
  const heading = document.querySelector(".leaderboard-heading");
  const filters = document.querySelector(".leaderboard-panel .filters");

  if (!panel || !heading || !filters) return;

  const headingHeight = heading.offsetHeight;
  const filtersHeight = filters.offsetHeight;

  panel.style.setProperty(
    "--ranking-heading-height",
    `${headingHeight}px`
  );

  panel.style.setProperty(
    "--ranking-table-top",
    `${headingHeight + filtersHeight}px`
  );
}

/* =========================================
   DASHBOARD DATA
========================================= */

async function fetchData(filename) {
  const response = await fetch(`${DATA}/${filename}`);

  if (!response.ok) {
    throw new Error(`${filename}: HTTP ${response.status}`);
  }

  return response.json();
}

async function loadDashboard() {
  try {
    const [
      activity,
      levels,
      classes,
      snapshot
    ] = await Promise.all([
      fetchData("activity.json"),
      fetchData("level_distribution.json"),
      fetchData("class_distribution.json"),
      fetchData("snapshot_range.json")
    ]);

    renderOverview(activity, levels, classes, snapshot);

    const feed = await fetchData("activity-feed.json").catch(() => null);
    renderRankingFeed(feed);

  } catch (error) {
    console.error("Dashboard loading failed:", error);

    const note = $("activity-note");

    if (note) {
      note.textContent =
        "Unable to load dashboard data. Check that the GitHub Actions data update completed successfully.";
    }
  }
}

/* =========================================
   DASHBOARD OVERVIEW
========================================= */

function renderOverview(activity, levels, classes, snapshot) {
  const levelCounts = levels.counts || [];
  const levelLabels = levels.labels || [];

  const totalCharacters = levelCounts.reduce(
    (sum, count) => sum + Number(count || 0),
    0
  );

  setText("total-characters", number(totalCharacters));
  setText("mini-ranked", number(totalCharacters));
  setText("level-total", shortNumber(totalCharacters));

  let highestLevel = 0;

  levelLabels.forEach((label, index) => {
    if (Number(levelCounts[index] || 0) > 0) {
      const end = Number(label.split(/[–-]/)[1]) || 0;
      highestLevel = Math.max(highestLevel, end);
    }
  });

  setText(
    "highest-level",
    highestLevel ? `${highestLevel} bracket` : "—"
  );

  setText(
    "mini-level",
    highestLevel ? `${highestLevel} bracket` : "—"
  );

  setText("active-players", number(activity.active_count));
  setText("mini-new", number(activity.new_count));

  renderLevelDistribution(levels);
  renderClassDistribution(classes);
  renderActivity(activity);

  setText(
    "updated-label",
    snapshot.min && snapshot.max
      ? `SNAPSHOTS: ${snapshot.min} — ${snapshot.max}`
      : "DATA UPDATED"
  );
}

/* =========================================
   LEVEL DISTRIBUTION
========================================= */

function renderLevelDistribution(data, classFilter = "all") {
  const groups = Array.from({ length: 20 }, (_, index) => ({
    label: `${index * 10 + 1}–${index * 10 + 10}`,
    min: index * 10 + 1,
    max: index * 10 + 10
  }));
  groups.push({ label: "201+", min: 201, max: Infinity });

  const selectedPlayers = classFilter === "all"
    ? allRankings
    : allRankings.filter(player => getClassFromJob(player.job) === classFilter);

  let values;
  if (allRankings.length) {
    values = groups.map(group => selectedPlayers.filter(player => {
      const level = Number(getPlayerCurrent(player).level || player.level || 0);
      return level >= group.min && level <= group.max;
    }).length);
  } else {
    const counts = data.counts || [];
    const labels = data.labels || [];
    values = groups.map(group => counts.reduce((sum, count, index) => {
      const start = Number(String(labels[index] || "").split(/[–-]/)[0]);
      return start >= group.min && start <= group.max ? sum + Number(count || 0) : sum;
    }, 0));
  }

  const total = values.reduce((sum, value) => sum + value, 0);
  const maxValue = Math.max(1, ...values);
  const colors = ["#5488ff", "#36c9e8", "#9a7bff", "#e47bc3"];
  const chart = $("level-bars");
  if (chart) {
    chart.innerHTML = groups.map((group, index) => `
      <div class="distribution-row">
        <span class="distribution-label">${group.label}</span>
        <span class="distribution-track"><i class="distribution-fill" style="width:${values[index] / maxValue * 100}%;background:${colors[Math.floor(index / 5) % colors.length]}"></i></span>
        <strong class="distribution-value">${number(values[index])}</strong>
      </div>
    `).join("");
  }

  setText("level-note", `${number(total)} characters${classFilter === "all" ? "" : ` in ${classFilter}`} across 21 level ranges.`);
}

function installLevelClassFilters() {
  const container = $("level-class-filters");
  if (!container) return;
  container.addEventListener("click", event => {
    const button = event.target.closest("button[data-level-class]");
    if (!button) return;
    container.querySelectorAll("button").forEach(item => item.classList.toggle("active", item === button));
    renderLevelDistribution({}, button.dataset.levelClass || "all");
  });
}

function parseFirstSeen(value) {
  if (!value) return NaN;
  const raw = String(value);
  const normalized = raw.replace(/_(\d{2})-(\d{2})-(\d{2})$/, "T$1:$2:$3Z").replace(/_(\d{2})-(\d{2})$/, "T$1:$2:00Z");
  const parsed = Date.parse(normalized);
  return Number.isFinite(parsed) ? parsed : Date.parse(raw);
}

function renderProgressionCards() {
  const period = getSelectedPeriod();
  const durations = { "12h": 12 * 3600000, "24h": 24 * 3600000, "7d": 7 * 86400000, "30d": 30 * 86400000, "all": Infinity };
  const cutoff = Date.now() - durations[period];
  const totals = { level: 0, fame: 0, quests: 0, cards: 0, exp: 0 };
  let newPlayers = 0;
  let foundPeriodData = false;
  let foundExpData = false;

  Object.values(playerHistory).forEach(record => {
    const firstSeen = parseFirstSeen(record.firstSeen);
    if (Number.isFinite(firstSeen) && firstSeen >= cutoff) newPlayers++;
    const changes = record.changes?.[period];
    if (changes) {
      ["level", "fame", "quests", "cards"].forEach(metric => {
        const value = changes[metric];
        if (value !== null && value !== undefined && Number.isFinite(Number(value))) {
          totals[metric] += Number(value);
          foundPeriodData = true;
        }
      });
    }

    // Use the collector's timestamp-anchored EXP window so this total,
    // the job leaderboards and the comparison table all share one value.
    const periodExperience = record.changes?.[period]?.experience;
    if (periodExperience !== null && periodExperience !== undefined && Number.isFinite(Number(periodExperience))) {
      totals.exp += Number(periodExperience);
      foundExpData = true;
    }
  });

  setText("progress-new-players", number(newPlayers));
  setText("progress-levels", foundPeriodData ? number(totals.level) : "—");
  setText("progress-exp", foundExpData ? number(totals.exp) : "—");
  setText("progress-fame", foundPeriodData ? number(totals.fame) : "—");
  setText("progress-quests", foundPeriodData ? number(totals.quests) : "—");
  setText("progress-cards", foundPeriodData ? number(totals.cards) : "—");
}

/* =========================================
   CLASS DISTRIBUTION
========================================= */

function renderClassDistribution(data) {
  const colors = {
    Warrior: "#ff666f",
    Magician: "#bb77ff",
    Archer: "#51d6a0",
    Thief: "#5488ff",
    Pirate: "#ffaa55",
    Beginner: "#95a5a6"
  };
  const classOrder = ["Warrior", "Magician", "Archer", "Thief", "Pirate"];
  const tierNames = ["1st Job", "2nd Job", "3rd Job", "4th Job"];
  const jobTier = new Map();

  const addJobs = (tier, names) => names.forEach(name =>
    jobTier.set(name.toLowerCase().replace(/[^a-z0-9]/g, ""), tier)
  );

  addJobs(0, ["Warrior", "Magician", "Archer", "Thief", "Pirate"]);
  addJobs(1, [
    "Fighter", "Page", "Spearman", "Fire Poison Wizard", "Fire/Poison Wizard",
    "Ice Lightning Wizard", "Ice/Lightning Wizard", "Cleric", "Hunter", "Crossbowman",
    "Assassin", "Bandit", "Brawler", "Gunslinger"
  ]);
  addJobs(2, [
    "Crusader", "White Knight", "Dragon Knight", "Fire Poison Mage", "Fire/Poison Mage",
    "Ice Lightning Mage", "Ice/Lightning Mage", "Priest", "Ranger", "Sniper",
    "Hermit", "Chief Bandit", "Marauder", "Outlaw"
  ]);
  addJobs(3, [
    "Hero", "Paladin", "Dark Knight", "Arch Mage (Fire Poison)", "Arch Mage (Ice Lightning)",
    "Bishop", "Bowmaster", "Marksman", "Night Lord", "Shadower", "Buccaneer", "Corsair"
  ]);

  const totals = {};
  const tierTotals = {};
  classOrder.forEach(className => {
    const jobs = data?.[className] || {};
    const tiers = [0, 0, 0, 0];
    Object.entries(jobs).forEach(([job, rawCount]) => {
      const count = Number(rawCount || 0);
      if (count <= 0) return;
      const key = String(job).toLowerCase().replace(/[^a-z0-9]/g, "");
      const tier = jobTier.has(key) ? jobTier.get(key) : 0;
      tiers[tier] += count;
    });
    totals[className] = tiers.reduce((sum, value) => sum + value, 0);
    tierTotals[className] = tiers;
  });

  const beginnerCount = Object.values(data?.Beginner || {}).reduce((sum, value) => sum + Number(value || 0), 0);
  const total = Object.values(totals).reduce((sum, value) => sum + value, 0) + beginnerCount;
  const chart = $("class-chart");
  if (!chart) return;
  if (!total) {
    chart.innerHTML = '<div class="distribution-loading">No class data available.</div>';
    return;
  }

  const familyRows = classOrder.filter(className => totals[className] > 0).map(className => {
    const classTotal = totals[className];
    const rows = tierTotals[className].map((count, index) => {
      const share = count / total * 100;
      return `
        <div class="distribution-job-row">
          <span class="distribution-label">${tierNames[index]}</span>
          <span class="distribution-track"><i class="distribution-fill" style="width:${share}%;background:${colors[className]}"></i></span>
          <strong class="distribution-value">${share.toFixed(1)}%</strong>
        </div>
      `;
    }).join("");
    return `
      <div class="distribution-subgroup">
        <div class="distribution-group-title"><span>${className} <span style="font-weight:400;color:var(--muted)">(${number(classTotal)})</span></span><span>${(classTotal / total * 100).toFixed(1)}%</span></div>
        ${rows}
      </div>
    `;
  }).join("");

  const beginnerRow = beginnerCount > 0 ? `
    <div class="distribution-subgroup">
      <div class="distribution-group-title"><span>Beginner <span style="font-weight:400;color:var(--muted)">(${number(beginnerCount)})</span></span><span>${(beginnerCount / total * 100).toFixed(1)}%</span></div>
      <div class="distribution-job-row">
        <span class="distribution-label">Beginner</span>
        <span class="distribution-track"><i class="distribution-fill" style="width:${beginnerCount / total * 100}%;background:${colors.Beginner}"></i></span>
        <strong class="distribution-value">${(beginnerCount / total * 100).toFixed(1)}%</strong>
      </div>
    </div>
  ` : "";

  chart.innerHTML = familyRows + beginnerRow;
  setText("class-note", `${number(total)} characters total. Each job tier shows its percentage of all ranked characters.`);
}

/* =========================================
   ACTIVITY CHART
========================================= */

function renderActivity(data) {
  const points = data.active || [];

  const bars = $("activity-bars");
  const labels = $("activity-labels");

  if (!bars || !labels) return;

  if (!points.length) {
    bars.innerHTML = "";
    labels.innerHTML = "";

    setText("activity-note", "No activity data available.");
    return;
  }

  const maximum = Math.max(
    ...points.map(point => Number(point.active_count || 0)),
    1
  );

  bars.innerHTML = points.map(point => {
    const count = Number(point.active_count || 0);
    const height = Math.max(3, count / maximum * 100);

    return `
      <span
        style="height:${height}%"
        title="${escapeHTML(point.label)}: ${number(count)} active"
      ></span>
    `;
  }).join("");

  labels.innerHTML = points.map(point => `
    <span>${escapeHTML(point.label)}</span>
  `).join("");

  setText(
    "activity-note",
    `${points.length} activity snapshots recorded.`
  );
}

/* =========================================
   OFFICIAL RANKING ACTIVITY FEED
========================================= */

function renderRankingFeed(data) {
  const list = $("ranking-feed-list");
  if (!list) return;

  if (!data || !Array.isArray(data.events) || !data.events.length) {
    list.innerHTML = `
      <div class="ranking-feed-empty">
        The feed will appear after the next successful rankings update.
      </div>
    `;
    setText("ranking-feed-updated", data?.updatedAt
      ? `Last checked ${new Date(data.updatedAt).toLocaleString("en-SG", { timeZone: "Asia/Singapore" })}`
      : "Waiting for first comparison");
    return;
  }

  const jobNames = typeof JOB_ID_NAMES !== "undefined" ? JOB_ID_NAMES : {};
  const rows = data.events.slice(0, 40).map(event => {
    const name = escapeHTML(event.name || "Unknown character");
    const job = escapeHTML(jobNames[Number(event.job)] || event.jobName || "");
    const oldRank = Number(event.oldRank || 0);
    const newRank = Number(event.newRank || 0);
    const levelChange = Number(event.levelChange || 0);
    const rankChange = Number(event.rankChange || 0);
    const details = [];
    let type = "rank";

    if (event.isNew) {
      type = "new";
      details.push(`entered the rankings at #${number(newRank)}`);
    } else if (event.isRemoved) {
      type = "down";
      details.push(`left the official rankings (was #${number(oldRank)})`);
    } else {
      if (levelChange > 0) {
        type = "level";
        details.push(`reached Lv.${number(event.newLevel)} (+${number(levelChange)} level${levelChange === 1 ? "" : "s"})`);
      }
      if (rankChange > 0) {
        if (type === "rank") type = "up";
        details.push(`climbed ${number(rankChange)} place${rankChange === 1 ? "" : "s"} (#${number(oldRank)} → #${number(newRank)})`);
      } else if (rankChange < 0) {
        if (type === "rank") type = "down";
        details.push(`moved down ${number(Math.abs(rankChange))} place${Math.abs(rankChange) === 1 ? "" : "s"} (#${number(oldRank)} → #${number(newRank)})`);
      }
      if (event.jobChanged) details.push(`advanced to ${escapeHTML(event.jobName || job || "a new job")}`);
    }

    if (!details.length) return "";
    return `
      <div class="ranking-feed-item ${type}">
        <span class="ranking-feed-marker"></span>
        <div class="ranking-feed-copy">
          <div class="ranking-feed-title"><strong>${name}</strong>${job ? `<span>${job}</span>` : ""}</div>
          <div class="ranking-feed-description">${details.join(" · ")}</div>
        </div>
        <div class="ranking-feed-rank">${newRank ? `#${number(newRank)}` : ""}</div>
      </div>
    `;
  }).filter(Boolean);

  list.innerHTML = rows.length ? rows.join("") : '<div class="ranking-feed-empty">No ranking changes in the latest snapshot.</div>';
  const updated = data.updatedAt
    ? new Date(data.updatedAt).toLocaleString("en-SG", { timeZone: "Asia/Singapore" })
    : "Unknown";
  setText("ranking-feed-updated", `${number(data.totalEvents || data.events.length)} changes · checked ${updated}`);
}

/* =========================================
   CHARACTER RANKINGS
========================================= */

const RANKING_BATCH_SIZE = 50;
const RANKING_SCROLL_THRESHOLD = 250;

const VALID_PERIODS = ["12h", "24h", "7d", "30d", "all"];

let allRankings = [];
let filteredRankings = [];
let visibleRankings = 0;
let isAppendingRankings = false;
let playerHistory = {};
let historyUpdated = "";
let rankingScrollScheduled = false;

function getSelectedPeriod() {
  const selected = $("ranking-period")?.value || "12h";

  return VALID_PERIODS.includes(selected)
    ? selected
    : "12h";
}

function getHistoryRecord(name) {
  if (!name) return null;

  return playerHistory[String(name).toLowerCase()] || null;
}

const FANTASIA_EXP_TO_LEVEL = [
  0,
  15, 34, 57, 92, 135, 372, 560, 840, 1242, 1716, 2302, 3063, 3907, 4964, 6267, 7687, 9396, 11430, 13616, 16173, 19139, 22292, 25902, 30009, 34339, 39214, 44678, 50400, 56759, 63800, 71134, 79200, 88042, 97213, 107210, 118080, 129313, 141471, 154598, 168123, 182670, 198287, 214334, 231503, 249840, 268642, 288665, 309957, 331747, 354858, 374304, 394816, 416451, 439273, 463345, 488736, 515518, 543768, 573566, 604997, 638151, 673121, 710008, 748916, 789957, 833246, 878908, 927072, 977875, 1031463, 1084597, 1140480, 1199253, 1261068, 1326081, 1394460, 1466378, 1542020, 1621578, 1705257, 1793271, 1885844, 1983215, 2085632, 2193357, 2306667, 2425853, 2551218, 2683087, 2821796, 2967702, 3121178, 3282621, 3452443, 3631081, 3818994, 4016666, 4224604, 4443344, 4673448, 4915509, 5170149, 5438024, 5719824, 6016275, 6328141, 6656225, 7001375, 7364479, 7746474, 8148346, 8571132, 9015924, 9483870, 9976179, 10494123, 11039039, 11612337, 12215498, 12850083, 13517733, 14220175, 14959228, 15736803, 16554915, 17415683, 18321335, 19274218, 20276803, 21331688, 22441607, 23609440, 24838216, 26131123, 27491515, 28922926, 30429070, 32013860, 33681411, 35436057, 37282357, 39225110, 41269367, 43420443, 45683934, 48065728, 50572023, 53209341, 55984548, 58904870, 61823738, 64888849, 68107591, 71487731, 75037428, 78765257, 82680233, 86791825, 91109989, 95645183, 100408404, 105411205, 110665731, 116184744, 121981660, 128070578, 134466316, 141184451, 148241352, 155654228, 163441166, 171621175, 180214239, 189241364, 198724626, 208687237, 219153592, 230149334, 241701424, 253838198, 266589447, 279986486, 294062235, 308851304, 324390073, 340716789, 357871664, 375896968, 394837142, 414738908, 437466600, 461439770, 486726669, 513399290, 541533571, 571209611, 602511898, 635529549, 670356568,
  0
];

function getPlayerCurrent(player) {
  const history = getHistoryRecord(player.name);
  const historicalCurrent = history?.current || {};

  return {
    rank: player.rank ?? historicalCurrent.rank ?? null,
    level: historicalCurrent.level ?? player.level ?? 0,
    fame: historicalCurrent.fame ?? player.fame ?? 0,
    quests: historicalCurrent.quests ?? player.quests ?? 0,
    cards: historicalCurrent.cards ?? player.cards ?? 0,
    experience: historicalCurrent.exp ?? player.experience ?? player.exp ?? 0,
    totalExpGained: history?.totalExpGained ?? historicalCurrent.totalExpGained ?? null
  };
}

function getCurrentLevelProgress(player) {
  const current = getPlayerCurrent(player);
  const level = Number(current.level || 0);
  if (!Number.isFinite(level) || level < 1 || level >= 200) return null;

  const required = FANTASIA_EXP_TO_LEVEL[level];
  const gained = Number(current.experience);
  if (!Number.isFinite(required) || required <= 0 || !Number.isFinite(gained) || gained < 0) return null;

  return Math.max(0, Math.min(100, (gained / required) * 100));
}

function getPlayerChange(player, metric, period = getSelectedPeriod()) {
  const history = getHistoryRecord(player.name);
  const changes = history?.changes || {};
  const periodChanges = changes[period] || {};

  return periodChanges[metric] ?? null;
}

const JOB_TIER_BY_ID = {
  0: 1, 100: 1, 200: 1, 300: 1, 400: 1, 500: 1,
  110: 2, 120: 2, 130: 2, 210: 2, 220: 2, 230: 2,
  310: 2, 320: 2, 410: 2, 420: 2, 510: 2, 520: 2,
  111: 3, 121: 3, 131: 3, 211: 3, 221: 3, 231: 3,
  311: 3, 321: 3, 411: 3, 421: 3, 511: 3, 521: 3,
  112: 4, 122: 4, 132: 4, 212: 4, 222: 4, 232: 4,
  312: 4, 322: 4, 412: 4, 422: 4, 512: 4, 522: 4
};

function getPlayerJobId(player) {
  for (const candidate of [player.job_id, player.jobId, player.job, player.job_name, player.jobName]) {
    if (candidate === null || candidate === undefined || candidate === "") continue;
    const value = Number(candidate);
    if (Number.isInteger(value) && Object.prototype.hasOwnProperty.call(JOB_TIER_BY_ID, value)) return value;
  }
  return null;
}

function getJobTier(player) {
  const id = getPlayerJobId(player);
  if (id !== null) return JOB_TIER_BY_ID[id];

  const name = String(player.job || player.job_name || player.jobName || "").toLowerCase();
  if (/(hero|paladin|dark knight|arch mage|bishop|bowmaster|marksman|night lord|shadower|buccaneer|corsair)/.test(name)) return 4;
  if (/(crusader|white knight|dragon knight|mage|priest|ranger|sniper|hermit|chief bandit|marauder|outlaw)/.test(name)) return 3;
  if (/(fighter|page|spearman|wizard|cleric|hunter|crossbowman|assassin|bandit|brawler|gunslinger)/.test(name)) return 2;
  if (/(beginner|warrior|magician|archer|thief|pirate)/.test(name)) return 1;
  return null;
}

function getJobIcon(player) {
  const id = getPlayerJobId(player);
  const family = id === null ? String(player.job || "").toLowerCase() : String(Math.floor(id / 100));
  if (family.includes("1") || family.includes("warrior")) return "⚔";
  if (family.includes("2") || family.includes("magician") || family.includes("wizard")) return "✦";
  if (family.includes("3") || family.includes("archer") || family.includes("ranger")) return "➶";
  if (family.includes("4") || family.includes("thief")) return "◈";
  if (family.includes("5") || family.includes("pirate")) return "⚓";
  return "✧";
}

function renderJobProgression() {
  const period = getSelectedPeriod();
  const periodLabels = { "12h": "12 HOURS", "24h": "24 HOURS", "7d": "7 DAYS", "30d": "30 DAYS", "all": "ALL TIME" };
  setText("job-progression-period", periodLabels[period] || "12 HOURS");

  const tiers = { 1: [], 2: [], 3: [], 4: [] };
  allRankings.forEach(player => {
    const tier = getJobTier(player);
    if (!tier) return;
    const expGained = getExperienceGained(player, period);
    if (expGained === null || !Number.isFinite(Number(expGained)) || Number(expGained) <= 0) return;
    const current = getPlayerCurrent(player);
    const levelChange = getPlayerChange(player, "level", period);
    tiers[tier].push({
      player,
      gained: Number(levelChange || 0),
      expGained: Number(expGained),
      level: Number(current.level || player.level || 0)
    });
  });

  Object.entries(tiers).forEach(([tier, players]) => {
    const container = $("job-tier-" + tier);
    if (!container) return;
    // EXP is the only ranking metric. Level gains are display-only.
    players.sort((a, b) => b.expGained - a.expGained || a.player.name.localeCompare(b.player.name));
    const top = players.slice(0, 10);
    if (!top.length) {
      container.innerHTML = `<div class="job-player-empty">No EXP gains recorded for this period.</div>`;
      return;
    }
    container.innerHTML = top.map((entry, index) => `
      <div class="job-leaderboard-row">
        <span class="job-place">${index + 1}</span>
        <span class="job-class-icon" aria-hidden="true">${getJobIcon(entry.player)}</span>
        <span class="job-player">
          <span class="job-player-name">${escapeHTML(entry.player.name)}</span>
          <span class="job-player-meta">Lv.${number(entry.level)} ${escapeHTML(entry.player.job || "")}</span>
        </span>
        <span class="job-player-gain">
          <span class="job-player-exp">+${shortNumber(entry.expGained)} EXP</span>
          ${entry.gained > 0 ? `<span>+${number(entry.gained)} LVL</span>` : ""}
        </span>
      </div>
    `).join("");
  });
}

async function loadRankings() {
  const tbody = $("ranking-body");

  if (!tbody) return;

  tbody.innerHTML = `
    <tr><td colspan="9">Loading character rankings...</td></tr>
  `;

  try {
    const [rankingResponse, historyResponse] = await Promise.all([
      fetch("./data.json", { cache: "no-store" }),
      fetch("./player-history.json", { cache: "no-store" })
    ]);

    if (!rankingResponse.ok) {
      throw new Error(`data.json returned HTTP ${rankingResponse.status}`);
    }

    const rankingData = await rankingResponse.json();

    allRankings = normalizeRankings(rankingData);

    if (!allRankings.length) {
      throw new Error("No character records found in data.json");
    }

    playerHistory = {};
    historyUpdated = "";

    if (historyResponse.ok) {
      const historyData = await historyResponse.json();

      const players = historyData.players || {};

      Object.entries(players).forEach(([name, record]) => {
        playerHistory[name.toLowerCase()] = record;
      });

      historyUpdated = historyData.lastUpdated || "";

      console.log(
        `Loaded history for ${Object.keys(playerHistory).length} characters.`
      );
    } else {
      console.warn(
        "player-history.json is not available yet. Showing current rankings without historical changes."
      );
    }

    console.log(`Loaded ${allRankings.length} character records.`);

    renderRankings();
    renderProgressionCards();
    renderJobProgression();
    renderLevelDistribution({}, "all");

  } catch (error) {
    console.error("Rankings loading failed:", error);

    tbody.innerHTML = `
      <tr>
        <td colspan="9">
          Unable to load character rankings. Check data.json.
        </td>
      </tr>
    `;

    setText("record-count", "0 RECORDS");
    setText("showing", "Rankings unavailable");
  }
}

const JOB_ID_NAMES = {
  0: "Beginner", 100: "Warrior", 110: "Fighter", 111: "Crusader", 112: "Hero",
  120: "Page", 121: "White Knight", 122: "Paladin", 130: "Spearman", 131: "Dragon Knight", 132: "Dark Knight",
  200: "Magician", 210: "Fire Poison Wizard", 211: "Fire Poison Mage", 212: "Arch Mage (Fire Poison)",
  220: "Ice Lightning Wizard", 221: "Ice Lightning Mage", 222: "Arch Mage (Ice Lightning)", 230: "Cleric", 231: "Priest", 232: "Bishop",
  300: "Archer", 310: "Hunter", 311: "Ranger", 312: "Bowmaster", 320: "Crossbowman", 321: "Sniper", 322: "Marksman",
  400: "Thief", 410: "Assassin", 411: "Hermit", 412: "Night Lord", 420: "Bandit", 421: "Chief Bandit", 422: "Shadower",
  500: "Pirate", 510: "Brawler", 511: "Marauder", 512: "Buccaneer", 520: "Gunslinger", 521: "Outlaw", 522: "Corsair"
};

function resolveJobName(player) {
  const candidates = [player.job_name, player.jobName, player.job, player.class_name, player.class];
  for (const candidate of candidates) {
    if (candidate === null || candidate === undefined || candidate === "") continue;
    const numeric = Number(candidate);
    if (Number.isFinite(numeric) && String(candidate).trim() !== "") {
      return JOB_ID_NAMES[numeric] || `Job ${numeric}`;
    }
    return String(candidate);
  }
  return "—";
}

function normalizeRankings(data) {
  let rankings = [];

  if (Array.isArray(data)) {
    rankings = data;
  } else {
    rankings =
      data.rankings ||
      data.players ||
      data.data ||
      [];
  }

  if (!Array.isArray(rankings)) return [];

  return rankings.map((player, index) => {
    const name = player.name || player.username || player.character || "";

    const rawJobId = [player.job_id, player.jobId, player.job]
      .map(value => Number(value))
      .find(value => Number.isInteger(value) && Object.prototype.hasOwnProperty.call(JOB_TIER_BY_ID, value));

    return {
      ...player,
      name: String(name),
      jobId: rawJobId ?? player.jobId ?? player.job_id ?? null,
      job: resolveJobName(player),
      rank: player.rank ?? index + 1
    };
  }).filter(player => player.name);
}

/* =========================================
   DELTA DISPLAY
========================================= */

function formatDelta(value, metric) {
  if (value === null || value === undefined || value === "") {
    return `<span class="ranking-delta neutral">—</span>`;
  }

  const delta = Number(value);

  if (!Number.isFinite(delta)) {
    return `<span class="ranking-delta neutral">—</span>`;
  }

  if (delta === 0) {
    return "";
  }

  if (metric === "rank") {
    if (delta < 0) {
      return `
        <span class="ranking-delta positive">
          ↑${number(Math.abs(delta))}
        </span>
      `;
    }

    return `
      <span class="ranking-delta negative">
        ↓${number(delta)}
      </span>
    `;
  }

  const cssClass = delta > 0 ? "positive" : "negative";
  const sign = delta > 0 ? "+" : "";

  return `
    <span class="ranking-delta ${cssClass}">
      ${sign}${number(delta)}
    </span>
  `;
}

function formatMetric(player, metric, displayValue) {
  const change = getPlayerChange(player, metric);

  return `
    ${number(displayValue)}
    ${formatDelta(change, metric)}
  `;
}

function getExperienceGained(player, period = getSelectedPeriod()) {
  const history = getHistoryRecord(player.name);
  const storedPeriodExperience = history?.changes?.[period]?.experience;
  if (storedPeriodExperience !== null && storedPeriodExperience !== undefined && Number.isFinite(Number(storedPeriodExperience))) {
    return Number(storedPeriodExperience);
  }
  const points = Array.isArray(history?.chartPoints) ? history.chartPoints : [];
  if (!points.length) return null;

  const durations = {
    "12h": 12 * 3600000,
    "24h": 24 * 3600000,
    "7d": 7 * 86400000,
    "30d": 30 * 86400000,
    all: Infinity
  };

  // Anchor the comparison to the latest collected point, not the viewer's
  // clock. This keeps 12h and 24h totals aligned with the data snapshot.
  const latestTime = points.reduce((latest, point) => {
    const time = Number(point[0]) * 1000;
    return Number.isFinite(time) ? Math.max(latest, time) : latest;
  }, -Infinity);

  if (!Number.isFinite(latestTime)) return null;

  const duration = durations[period] ?? durations["12h"];
  const cutoff = duration === Infinity ? -Infinity : latestTime - duration;
  let total = 0;
  let found = false;

  points.forEach(point => {
    const time = Number(point[0]) * 1000;
    const exp = Number(point[2]);
    if (Number.isFinite(time) && time > cutoff && time <= latestTime && Number.isFinite(exp)) {
      total += exp;
      found = true;
    }
  });

  return found ? total : null;
}

function getRankingStatus(player) {
  const history = getHistoryRecord(player.name);
  const changedAt = history?.lastStatChange ? Date.parse(history.lastStatChange) : NaN;
  if (!Number.isFinite(changedAt)) return { label: "PENDING", className: "pending" };
  const days = (Date.now() - changedAt) / 86400000;
  if (days <= 3) return { label: "ACTIVE", className: "active" };
  if (days <= 14) return { label: "SEMI ACTIVE", className: "semi-active" };
  return { label: "INACTIVE", className: "inactive" };
}

/* =========================================
   FILTER AND SORT
========================================= */

function getClassFromJob(job) {
  const value = String(job || "").toLowerCase();

  if (value === "beginner") return "Beginner";

  if (
    value.includes("warrior") ||
    ["fighter", "page", "spearman", "crusader", "white knight", "dragon knight", "hero", "paladin", "dark knight"].includes(value)
  ) {
    return "Warrior";
  }

  if (
    value.includes("magician") ||
    ["wizard", "cleric", "mage", "bishop", "arch mage"].includes(value)
  ) {
    return "Magician";
  }

  if (
    value.includes("archer") ||
    ["hunter", "crossbowman", "ranger", "sniper", "bowmaster", "marksman"].includes(value)
  ) {
    return "Archer";
  }

  if (
    value.includes("thief") ||
    ["assassin", "bandit", "hermit", "chief bandit", "night lord", "shadower"].includes(value)
  ) {
    return "Thief";
  }

  if (
    value.includes("pirate") ||
    ["brawler", "gunslinger", "marauder", "outlaw", "buccaneer", "corsair"].includes(value)
  ) {
    return "Pirate";
  }

  return value;
}

let rankingSort = { key: "rank", direction: "asc" };

function getFilteredRankings() {
  const search = ($("search")?.value || "").trim().toLowerCase();
  const classFilter = $("class-filter")?.value || "";

  let filtered = allRankings.filter(player => {
    const name = String(player.name || "").toLowerCase();
    const job = String(player.job || "");

    const matchesSearch = name.includes(search);
    const playerClass = getClassFromJob(job);

    const matchesClass =
      !classFilter ||
      classFilter.toLowerCase() === "all" ||
      playerClass.toLowerCase() === classFilter.toLowerCase() ||
      job.toLowerCase() === classFilter.toLowerCase();

    return matchesSearch && matchesClass;
  });

  const sortKey = rankingSort.key;

  filtered.sort((a, b) => {
    const aValues = getPlayerCurrent(a);
    const bValues = getPlayerCurrent(b);
    let comparison = 0;

    if (sortKey === "name" || sortKey === "job") {
      const aValue = String(a[sortKey] || "").toLowerCase();
      const bValue = String(b[sortKey] || "").toLowerCase();
      comparison = aValue.localeCompare(bValue);
    } else if (sortKey === "status") {
      const order = { "Active": 0, "Semi Active": 1, "Inactive": 2, "Pending": 3 };
      comparison = (order[getRankingStatus(a).label] ?? 4) - (order[getRankingStatus(b).label] ?? 4);
    } else {
      const aValue = sortKey === "experience" ? Number(getExperienceGained(a) || 0) : Number(aValues[sortKey] || 0);
      const bValue = sortKey === "experience" ? Number(getExperienceGained(b) || 0) : Number(bValues[sortKey] || 0);
      comparison = aValue - bValue;
    }

    return rankingSort.direction === "asc" ? comparison : -comparison;
  });

  return filtered;
}

/* =========================================
   CREATE CHARACTER ROW
========================================= */

function createRankingRow(player, filteredIndex = 0) {
  const current = getPlayerCurrent(player);
  const expGained = getExperienceGained(player);
  const status = getRankingStatus(player);

  return `
    <tr data-player-name="${escapeHTML(player.name)}">
      <td>${number(filteredIndex + 1)}</td>
      <td><strong>${escapeHTML(player.name)}</strong></td>
      <td>${escapeHTML(player.job)}</td>
      <td>${formatMetric(player, "level", current.level)}</td>
      <td>
        <div class="ranking-exp-cell">
          ${getCurrentLevelProgress(player) === null
            ? `<span class="ranking-exp-progress muted">—</span>`
            : `<span class="ranking-exp-progress">~${getCurrentLevelProgress(player).toFixed(1)}%</span>`}
          ${expGained === null || expGained === 0
            ? ""
            : `<span class="ranking-delta ${expGained > 0 ? "positive" : "negative"}">${expGained > 0 ? "+" : ""}${shortNumber(expGained)} EXP</span>`}
        </div>
      </td>
      <td>${formatMetric(player, "fame", current.fame)}</td>
      <td>${formatMetric(player, "quests", current.quests)}</td>
      <td>${formatMetric(player, "cards", current.cards)}</td>
      <td><span class="ranking-status ${status.className}">${status.label}</span></td>
    </tr>
  `;
}

/* =========================================
   RANKING COUNTER
========================================= */

function updateRankingCounter() {
  setText(
    "record-count",
    `${number(filteredRankings.length)} RECORDS`
  );

  setText(
    "showing",
    `Showing ${number(visibleRankings)} of ${number(filteredRankings.length)} characters`
  );
}

/* =========================================
   RENDER FIRST BATCH
========================================= */

function renderRankings() {
  const tbody = $("ranking-body");

  if (!tbody) return;

  filteredRankings = getFilteredRankings();
  visibleRankings = 0;

  tbody.innerHTML = "";

  if (!filteredRankings.length) {
    tbody.innerHTML = `
      <tr><td colspan="9">No matching characters found.</td></tr>
    `;

    updateRankingCounter();
    return;
  }

  loadMoreRankings();
}

/* =========================================
   LOAD NEXT 50
========================================= */

function loadMoreRankings() {
  const tbody = $("ranking-body");

  if (!tbody || isAppendingRankings) return;
  if (visibleRankings >= filteredRankings.length) return;

  isAppendingRankings = true;

  const nextBatch = filteredRankings.slice(
    visibleRankings,
    visibleRankings + RANKING_BATCH_SIZE
  );

  tbody.insertAdjacentHTML(
    "beforeend",
    nextBatch.map((player, index) => createRankingRow(player, visibleRankings + index)).join("")
  );

  visibleRankings += nextBatch.length;

  updateRankingCounter();

  isAppendingRankings = false;
}

/* =========================================
   SCROLL TO LOAD MORE
========================================= */

function checkRankingScroll() {
  if (visibleRankings >= filteredRankings.length) return;

  const nearBottom =
    window.innerHeight + window.scrollY >=
    document.documentElement.scrollHeight - RANKING_SCROLL_THRESHOLD;

  if (nearBottom) {
    loadMoreRankings();
  }
}

window.addEventListener("scroll", () => {
  if (rankingScrollScheduled) return;

  rankingScrollScheduled = true;

  requestAnimationFrame(() => {
    checkRankingScroll();
    rankingScrollScheduled = false;
  });
});

/* =========================================
   SEARCH AND FILTERS
========================================= */

const rankingHeaders = document.querySelectorAll("#rankings thead th[data-sort]");
function updateRankingSortIndicators() {
  rankingHeaders.forEach(header => {
    const active = header.dataset.sort === rankingSort.key;
    const indicator = header.querySelector(".sort-indicator");
    if (indicator) indicator.textContent = active ? (rankingSort.direction === "asc" ? "↑" : "↓") : "";
    if (active) header.setAttribute("aria-sort", rankingSort.direction === "asc" ? "ascending" : "descending");
    else header.removeAttribute("aria-sort");
  });
}
function activateRankingSort(header) {
  const key = header.dataset.sort;
  if (!key) return;
  if (rankingSort.key === key) {
    rankingSort.direction = rankingSort.direction === "asc" ? "desc" : "asc";
  } else {
    rankingSort.key = key;
    rankingSort.direction = ["name", "job"].includes(key) ? "asc" : (key === "rank" ? "asc" : "desc");
  }
  updateRankingSortIndicators();
  renderRankings();
}
rankingHeaders.forEach(header => {
  header.addEventListener("click", () => activateRankingSort(header));
  header.addEventListener("keydown", event => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      activateRankingSort(header);
    }
  });
});
updateRankingSortIndicators();

const searchInput = $("search");
const suggestions = $("search-suggestions");

if (searchInput) {
  searchInput.addEventListener("input", () => {
    if (suggestions) {
      suggestions.hidden = true;
      suggestions.innerHTML = "";
    }

    renderRankings();
  });
}

if ($("class-filter")) {
  $("class-filter").addEventListener("change", renderRankings);
}

if ($("ranking-period")) {
  // Always start with the 12 hour comparison window.
  $("ranking-period").value = "12h";

  $("ranking-period").addEventListener("change", () => {
    renderRankings();
    renderProgressionCards();
    renderJobProgression();

    if (activeProfileName) {
      const historyRecord = getHistoryRecord(activeProfileName);
      const selectedPeriod = getSelectedPeriod();
      const periodChanges = historyRecord?.changes?.[selectedPeriod] || {};

      setText(
        "profile-levels-gained",
        periodChanges.level === null || periodChanges.level === undefined
          ? "—"
          : `${periodChanges.level > 0 ? "+" : ""}${number(periodChanges.level)}`
      );

      renderProfileCharts(historyRecord, selectedPeriod);
    }
  });
}

/* =========================================
   CHARACTER PROFILE
========================================= */

function showChartPlaceholder(id, message) {
  const element = $(id);
  if (element) element.textContent = message;
}

function formatChartDate(seconds) {
  const date = new Date(Number(seconds) * 1000);
  if (!Number.isFinite(date.getTime())) return "";
  return date.toLocaleDateString("en-SG", {
    day: "2-digit",
    month: "short"
  });
}

function renderProfileLineChart(id, chartPoints, valueIndex, options = {}) {
  const element = $(id);
  if (!element) return;

  const points = (Array.isArray(chartPoints) ? chartPoints : [])
    .map(point => ({
      time: Number(point[0]),
      value: point[valueIndex] === null ? null : Number(point[valueIndex])
    }))
    .filter(point =>
      Number.isFinite(point.time) &&
      point.value !== null &&
      Number.isFinite(point.value)
    );

  if (points.length < 2) {
    showChartPlaceholder(
      id,
      points.length
        ? "Not enough historical points to draw a chart."
        : "No chart data available for the last 30 days."
    );
    return;
  }

  const width = 800;
  const height = 190;
  const left = 48;
  const right = 16;
  const top = 16;
  const bottom = 32;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;

  let minValue = Math.min(...points.map(point => point.value));
  let maxValue = Math.max(...points.map(point => point.value));

  if (minValue === maxValue) {
    const padding = Math.abs(minValue) * 0.05 || 1;
    minValue -= padding;
    maxValue += padding;
  }

  const range = maxValue - minValue;
  const coordinates = points.map((point, index) => {
    const x = left + (index / (points.length - 1)) * plotWidth;
    const y = top + ((maxValue - point.value) / range) * plotHeight;
    return { ...point, x, y };
  });

  const line = coordinates
    .map(point => `${point.x.toFixed(1)},${point.y.toFixed(1)}`)
    .join(" ");

  const grid = [0, 0.5, 1].map(ratio => {
    const y = top + ratio * plotHeight;
    const value = maxValue - ratio * range;
    return `
      <line x1="${left}" y1="${y}" x2="${width - right}" y2="${y}"
        stroke="rgba(132,149,179,0.18)" stroke-width="1" />
      <text x="${left - 8}" y="${y + 3}" text-anchor="end">
        ${escapeHTML(shortNumber(value))}
      </text>
    `;
  }).join("");

  const markers = coordinates.map(point => `
    <circle cx="${point.x}" cy="${point.y}" r="2.8"
      fill="${options.color || "#36c9e8"}">
      <title>${formatChartDate(point.time)}: ${escapeHTML(number(point.value))}</title>
    </circle>
  `).join("");

  const firstDate = formatChartDate(points[0].time);
  const middleDate = formatChartDate(points[Math.floor(points.length / 2)].time);
  const lastDate = formatChartDate(points[points.length - 1].time);

  element.innerHTML = `
    <svg viewBox="0 0 ${width} ${height}" role="img"
      aria-label="${escapeHTML(options.label || "Character progression")} for ${escapeHTML(options.periodLabel || "the selected period")}">
      ${grid}
      <polyline points="${line}" fill="none"
        stroke="${options.color || "#36c9e8"}"
        stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />
      ${markers}
      <text x="${left}" y="${height - 8}" text-anchor="start">${firstDate}</text>
      <text x="${width / 2}" y="${height - 8}" text-anchor="middle">${middleDate}</text>
      <text x="${width - right}" y="${height - 8}" text-anchor="end">${lastDate}</text>
    </svg>
  `;
}

function renderProfileCharts(historyRecord, period = getSelectedPeriod()) {
  const allPoints = historyRecord?.chartPoints || [];
  const periodDurations = {
    "12h": 12 * 60 * 60,
    "24h": 24 * 60 * 60,
    "7d": 7 * 24 * 60 * 60,
    "30d": 30 * 24 * 60 * 60
  };
  const periodLabels = {
    "12h": "the last 12 hours",
    "24h": "the last 24 hours",
    "7d": "the last 7 days",
    "30d": "the last 30 days",
    "all": "all available history (up to 30 days)"
  };

  const latestTimestamp = allPoints.reduce(
    (latest, point) => Math.max(latest, Number(point[0]) || 0),
    0
  );
  const duration = periodDurations[period];
  const points = duration
    ? allPoints.filter(point => Number(point[0]) >= latestTimestamp - duration)
    : allPoints;
  const periodLabel = periodLabels[period] || periodLabels["12h"];

  if (!points.length) {
    const message = allPoints.length
      ? `No chart data available for ${periodLabel}.`
      : historyRecord?.historyPoints
        ? "No chart data available. Run the updated data collection workflow."
        : "No historical data available.";
    showChartPlaceholder("profile-level-chart", message);
    showChartPlaceholder("profile-exp-chart", message);
    showChartPlaceholder("profile-rank-chart", message);
    return;
  }

  const chartOptions = { periodLabel };

  renderProfileLineChart("profile-level-chart", points, 1, {
    ...chartOptions,
    label: "Level history",
    color: "#36c9e8"
  });

  renderProfileLineChart("profile-exp-chart", points, 2, {
    ...chartOptions,
    label: "EXP gained",
    color: "#9a7bff"
  });

  renderProfileLineChart("profile-rank-chart", points, 3, {
    ...chartOptions,
    label: "World rank history",
    color: "#5488ff"
  });
}

function openPlayerProfile(name) {
  const player = allRankings.find(
    item => item.name.toLowerCase() === String(name).toLowerCase()
  );

  if (!player) return;

  activeProfileName = player.name;

  const current = getPlayerCurrent(player);
  const historyRecord = getHistoryRecord(player.name);
  const selectedPeriod = getSelectedPeriod();
  const periodChanges = historyRecord?.changes?.[selectedPeriod] || {};

  setText("profile-name", player.name);
  setText("profile-job", player.job);

  setText("profile-rank", number(current.rank));
  setText("profile-level", number(current.level));
  setText(
    "profile-exp",
    current.totalExpGained !== null && current.totalExpGained !== undefined
      ? number(current.totalExpGained)
      : "—"
  );

  setText(
    "profile-average-exp",
    historyRecord?.avg_exp_per_day
      ? number(historyRecord.avg_exp_per_day)
      : "—"
  );

  setText(
    "profile-levels-gained",
    periodChanges.level === null || periodChanges.level === undefined
      ? "—"
      : `${periodChanges.level > 0 ? "+" : ""}${number(periodChanges.level)}`
  );

  setText("profile-fame", number(current.fame));
  setText("profile-quests", number(current.quests));
  setText("profile-cards", number(current.cards));

  setText(
    "profile-days",
    historyRecord?.historyPoints
      ? `${number(historyRecord.historyPoints)} history points`
      : "—"
  );

  setText(
    "profile-first-seen",
    historyRecord?.firstSeen || "—"
  );

  setText(
    "profile-last-active",
    historyRecord?.lastActive || "—"
  );

  setText(
    "profile-updated",
    historyUpdated || "—"
  );

  renderProfileCharts(historyRecord);

  // Show the profile section.
  if ($("dashboard-view")) {
    $("dashboard-view").hidden = true;
  }

  if ($("player-profile")) {
    $("player-profile").hidden = false;
  }

  // IMPORTANT: reveal the actual profile content.
  if ($("profile-content")) {
    $("profile-content").hidden = false;
  }

  if ($("profile-loading")) {
    $("profile-loading").hidden = true;
  }

  if ($("profile-error")) {
    $("profile-error").hidden = true;
  }

  setText("page-title", player.name);

  history.pushState(
    { profile: player.name },
    "",
    `#player/${encodeURIComponent(player.name)}`
  );

  window.scrollTo({
    top: 0,
    behavior: "smooth"
  });
}

/* =========================================
   RANKING ROW CLICK
========================================= */

if ($("ranking-body")) {
  $("ranking-body").addEventListener("click", event => {
    const row = event.target.closest("tr[data-player-name]");

    if (!row) return;

    openPlayerProfile(row.dataset.playerName);
  });
}

/* =========================================
   DASHBOARD NAVIGATION
========================================= */

function showDashboard() {
  activeProfileName = null;

  if ($("dashboard-view")) {
    $("dashboard-view").hidden = false;
  }

  if ($("player-profile")) {
    $("player-profile").hidden = true;
  }

  // Hide profile content when returning to dashboard.
  if ($("profile-content")) {
    $("profile-content").hidden = true;
  }

  if ($("profile-loading")) {
    $("profile-loading").hidden = true;
  }

  if ($("profile-error")) {
    $("profile-error").hidden = true;
  }

  setText("page-title", "Server Overview");

  history.pushState({}, "", "#overview");

  window.scrollTo({
    top: 0,
    behavior: "smooth"
  });
}

if ($("back-to-dashboard")) {
  $("back-to-dashboard").addEventListener(
    "click",
    showDashboard
  );
}

/* =========================================
   NAVIGATION LINKS
========================================= */

if ($("home-link")) {
  $("home-link").addEventListener("click", event => {
    event.preventDefault();
    showDashboard();
  });
}

document.querySelectorAll(".nav-link").forEach(link => {
  link.addEventListener("click", event => {
    const view = link.dataset.view;

    if (view === "overview") {
      event.preventDefault();
      showDashboard();
      return;
    }

    document.querySelectorAll(".nav-link").forEach(item => {
      item.classList.remove("active");
    });

    link.classList.add("active");

    if ($("page-title")) {
      $("page-title").textContent =
        view.charAt(0).toUpperCase() + view.slice(1);
    }
  });
});

window.addEventListener("popstate", () => {
  showDashboard();
});

/* =========================================
   SIDEBAR CLOCKS
========================================= */

function getNextScheduledFetch(now = new Date()) {
  // GitHub Actions runs at 00:05 and 12:05 UTC (08:05 and 20:05 SGT).
  const scheduleMinutes = [5, 12 * 60 + 5];
  const currentMinutes = now.getUTCHours() * 60 + now.getUTCMinutes();

  for (const minutes of scheduleMinutes) {
    if (currentMinutes < minutes) {
      return new Date(Date.UTC(
        now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(),
        Math.floor(minutes / 60), minutes % 60, 0
      ));
    }
  }

  return new Date(Date.UTC(
    now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1,
    0, 5, 0
  ));
}

function updateSidebarClocks() {
  const now = new Date();
  const clock = $("server-clock");
  const countdown = $("next-fetch-countdown");
  const label = $("next-fetch-label");

  if (clock) {
    clock.textContent = new Intl.DateTimeFormat("en-GB", {
      timeZone: "UTC", hour: "2-digit", minute: "2-digit",
      second: "2-digit", hour12: false
    }).format(now);
  }

  const nextFetch = getNextScheduledFetch(now);
  const remainingSeconds = Math.max(0, Math.floor((nextFetch.getTime() - now.getTime()) / 1000));
  const hours = Math.floor(remainingSeconds / 3600);
  const minutes = Math.floor((remainingSeconds % 3600) / 60);
  const seconds = remainingSeconds % 60;

  if (countdown) {
    countdown.textContent = [hours, minutes, seconds]
      .map(value => String(value).padStart(2, "0"))
      .join(":");
  }

  if (label) {
    const utcTime = new Intl.DateTimeFormat("en-GB", {
      timeZone: "UTC", hour: "2-digit", minute: "2-digit", hour12: false
    }).format(nextFetch);
    const singaporeTime = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Singapore", hour: "2-digit", minute: "2-digit", hour12: false
    }).format(nextFetch);
    label.textContent = `${utcTime} UTC · ${singaporeTime} SGT`;
  }
}

/* =========================================
   INITIALIZE
========================================= */

installRankingStickyStyles();
installLevelClassFilters();
updateSidebarClocks();
setInterval(updateSidebarClocks, 1000);
loadDashboard();
loadRankings();
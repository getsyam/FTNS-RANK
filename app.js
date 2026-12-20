
/* =========================================
   FTNS — FANTASIA OBSERVATORY
   Dashboard + Sticky Infinite Rankings
========================================= */

const DATA = "./data";
const $ = (id) => document.getElementById(id);

const number = (value) =>
  Number(value || 0).toLocaleString("en-US");

const shortNumber = (value) => {
  value = Number(value || 0);

  if (value >= 1e9) return (value / 1e9).toFixed(1) + "B";
  if (value >= 1e6) return (value / 1e6).toFixed(1) + "M";
  if (value >= 1e3) return (value / 1e3).toFixed(1) + "K";

  return number(value);
};

const escapeHTML = (value) =>
  String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);

/* =========================================
   STICKY RANKINGS HEADER
========================================= */

function installRankingStickyStyles() {
  const style = document.createElement("style");

  style.textContent = `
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

    .leaderboard-panel .table-wrapper {
      overflow: visible;
    }

    .leaderboard-panel thead th {
      position: sticky;
      top: var(--ranking-table-top, 140px);
      z-index: 28;
      background: #192944;
    }

    @media (max-width: 760px) {
      .leaderboard-panel .table-wrapper {
        overflow-x: auto;
        overflow-y: visible;
      }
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

  if ($("total-characters")) {
    $("total-characters").textContent = number(totalCharacters);
  }

  if ($("mini-ranked")) {
    $("mini-ranked").textContent = number(totalCharacters);
  }

  if ($("level-total")) {
    $("level-total").textContent = shortNumber(totalCharacters);
  }

  let highestLevel = 0;

  levelLabels.forEach((label, index) => {
    if (Number(levelCounts[index] || 0) > 0) {
      const end = Number(label.split(/[–-]/)[1]) || 0;
      highestLevel = Math.max(highestLevel, end);
    }
  });

  if ($("highest-level")) {
    $("highest-level").textContent =
      highestLevel ? `${highestLevel} bracket` : "—";
  }

  if ($("mini-level")) {
    $("mini-level").textContent =
      highestLevel ? `${highestLevel} bracket` : "—";
  }

  if ($("active-players")) {
    $("active-players").textContent =
      number(activity.active_count);
  }

  if ($("mini-new")) {
    $("mini-new").textContent =
      number(activity.new_count);
  }

  renderLevelDistribution(levels);
  renderClassDistribution(classes);
  renderActivity(activity);

  if ($("updated-label")) {
    $("updated-label").textContent =
      snapshot.min && snapshot.max
        ? `SNAPSHOTS: ${snapshot.min} — ${snapshot.max}`
        : "DATA UPDATED";
  }

  if ($("total-guilds")) {
    $("total-guilds").textContent = "—";
  }

  if ($("mini-guilds")) {
    $("mini-guilds").textContent = "—";
  }
}

/* =========================================
   LEVEL DISTRIBUTION
========================================= */

function renderLevelDistribution(data) {
  const counts = data.counts || [];
  const labels = data.labels || [];

  const groups = [
    { label: "Level 1–50", min: 1, max: 50, color: "#5488ff" },
    { label: "Level 51–100", min: 51, max: 100, color: "#36c9e8" },
    { label: "Level 101–150", min: 101, max: 150, color: "#9a7bff" },
    { label: "Level 151–200", min: 151, max: 200, color: "#e47bc3" }
  ];

  const values = groups.map(group => {
    return counts.reduce((sum, count, index) => {
      const start = Number(
        String(labels[index] || "").split(/[–-]/)[0]
      );

      return start >= group.min && start <= group.max
        ? sum + Number(count || 0)
        : sum;
    }, 0);
  });

  const total = values.reduce(
    (sum, value) => sum + value,
    0
  );

  let current = 0;

  const gradient = groups.map((group, index) => {
    const start = current;

    current += total
      ? values[index] / total * 100
      : 0;

    return `${group.color} ${start}% ${current}%`;
  });

  const donut = $("level-donut");

  if (donut) {
    donut.style.background =
      `conic-gradient(${gradient.join(", ")})`;
  }

  const legend = $("level-legend");

  if (legend) {
    legend.innerHTML = groups.map((group, index) => `
      <div>
        <i style="background:${group.color}"></i>
        <span>${group.label}</span>
        <b>${number(values[index])}</b>
      </div>
    `).join("");
  }

  if ($("level-note")) {
    $("level-note").textContent =
      `${number(total)} characters across all level ranges.`;
  }
}

/* =========================================
   CLASS DISTRIBUTION
========================================= */

function renderClassDistribution(data) {
  const colors = {
    Warrior: "#ff5555",
    Magician: "#bb77ff",
    Archer: "#51d6a0",
    Thief: "#5488ff",
    Pirate: "#ffaa55",
    Beginner: "#95a5a6"
  };

  const totals = {};

  Object.entries(data).forEach(([className, jobs]) => {
    totals[className] = Object.values(jobs).reduce(
      (sum, value) => sum + Number(value || 0),
      0
    );
  });

  const total = Object.values(totals).reduce(
    (sum, value) => sum + value,
    0
  );

  const chart = $("class-chart");

  if (!chart) return;

  chart.innerHTML = `
    <div class="mini-stat-list" style="width:100%">
      ${Object.entries(totals).map(([name, value]) => `
        <div>
          <span>
            <i style="
              display:inline-block;
              width:7px;
              height:7px;
              border-radius:50%;
              background:${colors[name] || "#8495b3"};
              margin-right:8px
            "></i>
            ${escapeHTML(name)}
          </span>
          <strong>${number(value)}</strong>
        </div>
      `).join("")}

      <div>
        <span>Total characters</span>
        <strong>${number(total)}</strong>
      </div>
    </div>
  `;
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

    if ($("activity-note")) {
      $("activity-note").textContent =
        "No activity data available.";
    }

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

  if ($("activity-note")) {
    $("activity-note").textContent =
      `${points.length} activity snapshots recorded.`;
  }
}

/* =========================================
   CHARACTER RANKINGS
   50 characters per batch
========================================= */

const RANKING_BATCH_SIZE = 50;
const RANKING_SCROLL_THRESHOLD = 250;

let allRankings = [];
let filteredRankings = [];
let visibleRankings = 0;
let isAppendingRankings = false;

async function loadRankings() {
  const tbody = $("ranking-body");

  if (!tbody) return;

  tbody.innerHTML = `
    <tr><td colspan="6">Loading character rankings...</td></tr>
  `;

  try {
    const response = await fetch("./data.json", {
      cache: "no-store"
    });

    if (!response.ok) {
      throw new Error(`data.json returned HTTP ${response.status}`);
    }

    const data = await response.json();

    allRankings = Array.isArray(data)
      ? data
      : data.rankings || data.players || data.data || [];

    if (!Array.isArray(allRankings) || !allRankings.length) {
      throw new Error("No character records found in data.json");
    }

    console.log(`Loaded ${allRankings.length} character records.`);

    renderRankings();

  } catch (error) {
    console.error("Rankings loading failed:", error);

    tbody.innerHTML = `
      <tr>
        <td colspan="6">
          Unable to load character rankings. Check data.json.
        </td>
      </tr>
    `;

    if ($("record-count")) {
      $("record-count").textContent = "0 RECORDS";
    }

    if ($("showing")) {
      $("showing").textContent = "Rankings unavailable";
    }
  }
}

/* =========================================
   FILTER AND SORT
========================================= */

function getFilteredRankings() {
  const search = ($("search")?.value || "").trim().toLowerCase();
  const classFilter = $("class-filter")?.value || "";
  const sortFilter = $("sort-filter")?.value || "";

  let filtered = allRankings.filter(player => {
    const name = String(player.name || "").toLowerCase();
    const job = String(player.job || player.job_name || "");

    const matchesSearch = name.includes(search);

    const matchesClass =
      !classFilter ||
      classFilter.toLowerCase() === "all" ||
      job.toLowerCase() === classFilter.toLowerCase();

    return matchesSearch && matchesClass;
  });

  const sortOptions = {
    rank: "rank",
    level: "level",
    exp: "experience",
    experience: "experience",
    fame: "fame"
  };

  const sortKey = sortOptions[sortFilter.toLowerCase()];

  if (sortKey) {
    filtered.sort((a, b) => {
      const difference =
        Number(a[sortKey] || 0) - Number(b[sortKey] || 0);

      return sortKey === "rank" ? difference : -difference;
    });
  } else {
    filtered.sort((a, b) =>
      Number(a.rank || 0) - Number(b.rank || 0)
    );
  }

  return filtered;
}

/* =========================================
   CREATE CHARACTER ROW
========================================= */

function createRankingRow(player) {
  return `
    <tr>
      <td>${number(player.rank)}</td>
      <td>${escapeHTML(player.name)}</td>
      <td>${escapeHTML(player.job || player.job_name || "—")}</td>
      <td>${number(player.level)}</td>
      <td>${shortNumber(player.experience ?? player.exp)}</td>
      <td>—</td>
    </tr>
  `;
}

/* =========================================
   RANKING COUNTER
========================================= */

function updateRankingCounter() {
  if ($("record-count")) {
    $("record-count").textContent =
      `${number(filteredRankings.length)} RECORDS`;
  }

  if ($("showing")) {
    $("showing").textContent =
      `Showing ${number(visibleRankings)} of ${number(filteredRankings.length)} characters`;
  }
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
      <tr><td colspan="6">No matching characters found.</td></tr>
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

  const html = nextBatch.map(createRankingRow).join("");

  tbody.insertAdjacentHTML("beforeend", html);

  visibleRankings += nextBatch.length;

  updateRankingCounter();

  isAppendingRankings = false;

  // No automatic recursive loading here.
  // The next batch waits for the user's scroll.
}

/* =========================================
   SCROLL TO LOAD MORE
========================================= */

let rankingScrollScheduled = false;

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

if ($("sort-filter")) {
  $("sort-filter").addEventListener("change", renderRankings);
}

/* =========================================
   DASHBOARD NAVIGATION
========================================= */

function showDashboard() {
  if ($("dashboard-view")) {
    $("dashboard-view").hidden = false;
  }

  if ($("player-profile")) {
    $("player-profile").hidden = true;
  }

  if ($("page-title")) {
    $("page-title").textContent = "Server Overview";
  }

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
   INITIALIZE
========================================= */

installRankingStickyStyles();
loadDashboard();
loadRankings();

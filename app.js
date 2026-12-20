
const API = "https://fantasiastats.win/api";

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
  String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);

async function fetchAPI(endpoint) {
  const response = await fetch(`${API}${endpoint}`);

  if (!response.ok) {
    throw new Error(`API error: ${response.status}`);
  }

  return response.json();
}

/* ----------------------------------
   DASHBOARD
---------------------------------- */

async function loadDashboard() {
  try {
    const [
      activity,
      levels,
      classes,
      snapshot
    ] = await Promise.all([
      fetchAPI("/activity?hours=720"),
      fetchAPI("/level_distribution"),
      fetchAPI("/class_distribution"),
      fetchAPI("/snapshot_range")
    ]);

    const activeCount = activity.active_count ?? 0;

    $("active-players").textContent = number(activeCount);

    const levelCounts = levels.counts || [];
    const levelLabels = levels.labels || [];

    const totalCharacters = levelCounts.reduce(
      (sum, count) => sum + count,
      0
    );

    $("total-characters").textContent = number(totalCharacters);
    $("mini-ranked").textContent = number(totalCharacters);
    $("level-total").textContent = shortNumber(totalCharacters);

    const highestLevel = levelLabels.reduce(
      (highest, label, index) => {
        if (levelCounts[index] > 0) {
          const end = Number(label.split(/[–-]/)[1]);
          return Math.max(highest, end || 0);
        }
        return highest;
      },
      0
    );

    $("highest-level").textContent = highestLevel || "—";
    $("mini-level").textContent = highestLevel || "—";

    renderLevelDistribution(levels);
    renderClassDistribution(classes);
    renderActivity(activity);

    $("mini-new").textContent = number(activity.new_count || 0);

    $("updated-label").textContent =
      `SNAPSHOTS: ${snapshot.min} — ${snapshot.max}`;

  } catch (error) {
    console.error("Dashboard loading failed:", error);
    $("activity-note").textContent =
      "Unable to load dashboard data. Check API availability.";
  }
}

/* ----------------------------------
   LEVEL DISTRIBUTION
---------------------------------- */

function renderLevelDistribution(data) {
  const counts = data.counts || [];
  const labels = data.labels || [];

  const groups = [
    { label: "Level 1–50", min: 1, max: 50, color: "#5488ff" },
    { label: "Level 51–100", min: 51, max: 100, color: "#36c9e8" },
    { label: "Level 101–150", min: 101, max: 150, color: "#9a7bff" },
    { label: "Level 151+", min: 151, max: 200, color: "#e47bc3" }
  ];

  const values = groups.map(group => {
    return counts.reduce((sum, count, index) => {
      const start = Number(labels[index].split(/[–-]/)[0]);
      return start >= group.min && start <= group.max
        ? sum + count
        : sum;
    }, 0);
  });

  const total = values.reduce((sum, value) => sum + value, 0);

  let current = 0;

  const gradient = groups.map((group, index) => {
    const start = current;
    current += total ? values[index] / total * 100 : 0;

    return `${group.color} ${start}% ${current}%`;
  });

  $("level-donut").style.background =
    `conic-gradient(${gradient.join(", ")})`;

  $("level-legend").innerHTML = groups.map((group, index) => `
    <div>
      <i style="background:${group.color}"></i>
      <span>${group.label}</span>
      <b>${number(values[index])}</b>
    </div>
  `).join("");

  $("level-note").textContent =
    `${number(total)} characters across all level ranges.`;
}

/* ----------------------------------
   CLASS DISTRIBUTION
---------------------------------- */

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
      (sum, value) => sum + value,
      0
    );
  });

  const total = Object.values(totals).reduce(
    (sum, value) => sum + value,
    0
  );

  $("class-chart").innerHTML = `
    <div class="mini-stat-list" style="width:100%">
      ${Object.entries(totals).map(([name, value]) => `
        <div>
          <span>
            <i style="
              display:inline-block;
              width:7px;
              height:7px;
              border-radius:50%;
              background:${colors[name]};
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

/* ----------------------------------
   ACTIVITY CHART
---------------------------------- */

function renderActivity(data) {
  const points = data.active || [];

  if (!points.length) {
    $("activity-note").textContent = "No activity data available.";
    return;
  }

  const maximum = Math.max(
    ...points.map(point => point.active_count || 0),
    1
  );

  $("activity-bars").innerHTML = points.map(point => {
    const height = Math.max(
      3,
      (point.active_count / maximum) * 100
    );

    return `
      <span
        style="height:${height}%"
        title="${escapeHTML(point.label)}: ${number(point.active_count)} active"
      ></span>
    `;
  }).join("");

  $("activity-labels").innerHTML = points.map(point => `
    <span>${escapeHTML(point.label)}</span>
  `).join("");

  $("activity-note").textContent =
    `${points.length} activity snapshots recorded.`;
}

/* ----------------------------------
   LIVE PLAYER SEARCH
---------------------------------- */

let searchTimeout;
let searchRequest = 0;

const searchInput = $("search");
const suggestions = $("search-suggestions");

searchInput.addEventListener("input", () => {
  clearTimeout(searchTimeout);

  const query = searchInput.value.trim();

  if (query.length < 2) {
    suggestions.hidden = true;
    suggestions.innerHTML = "";
    return;
  }

  searchTimeout = setTimeout(() => {
    searchPlayers(query);
  }, 250);
});

async function searchPlayers(query) {
  const requestId = ++searchRequest;

  try {
    const results = await fetchAPI(
      `/players/search?q=${encodeURIComponent(query)}`
    );

    if (requestId !== searchRequest) return;

    if (!Array.isArray(results) || !results.length) {
      suggestions.innerHTML = `
        <div class="search-suggestion">
          <span>No characters found.</span>
        </div>
      `;
      suggestions.hidden = false;
      return;
    }

    suggestions.innerHTML = results.map(player => `
      <div
        class="search-suggestion"
        data-player="${escapeHTML(player.name)}"
      >
        <div>
          <div class="search-suggestion-name">
            ${escapeHTML(player.name)}
          </div>
          <div class="search-suggestion-job">
            ${escapeHTML(player.job_name)}
          </div>
        </div>
        <span class="search-suggestion-level">
          Lv. ${number(player.level)}
        </span>
      </div>
    `).join("");

    suggestions.hidden = false;

  } catch (error) {
    console.error("Player search failed:", error);
  }
}

suggestions.addEventListener("click", event => {
  const item = event.target.closest("[data-player]");

  if (!item) return;

  openPlayer(item.dataset.player);
});

document.addEventListener("click", event => {
  if (
    !event.target.closest(".player-search-wrap")
  ) {
    suggestions.hidden = true;
  }
});

/* ----------------------------------
   PLAYER PROFILE
---------------------------------- */

async function openPlayer(name) {
  suggestions.hidden = true;
  $("search").value = name;

  $("dashboard-view").hidden = true;
  $("player-profile").hidden = false;

  $("profile-loading").hidden = false;
  $("profile-error").hidden = true;
  $("profile-content").hidden = true;

  $("page-title").textContent = name;
  window.scrollTo({ top: 0, behavior: "smooth" });

  history.pushState(
    { player: name },
    "",
    `#player/${encodeURIComponent(name)}`
  );

  try {
    const player = await fetchAPI(
      `/player/${encodeURIComponent(name)}`
    );

    renderPlayerProfile(player);

    $("profile-loading").hidden = true;
    $("profile-content").hidden = false;

  } catch (error) {
    console.error("Player profile failed:", error);

    $("profile-loading").hidden = true;
    $("profile-error").hidden = false;
    $("profile-error").textContent =
      "Unable to load this character profile.";
  }
}

function renderPlayerProfile(player) {
  $("profile-name").textContent = player.name;
  $("profile-avatar").textContent =
    player.name.charAt(0).toUpperCase();

  $("profile-job").textContent =
    `${player.job_name} · ${player.class}`;

  $("profile-rank").textContent =
    `#${number(player.rank)}`;

  $("profile-level").textContent = number(player.level);
  $("profile-exp").textContent = shortNumber(player.total_exp_gained);
  $("profile-average-exp").textContent = shortNumber(player.avg_exp_per_day);
  $("profile-levels-gained").textContent = number(player.levels_gained);

  $("profile-fame").textContent = number(player.fame);
  $("profile-quests").textContent = number(player.quests);
  $("profile-cards").textContent = number(player.cards);
  $("profile-days").textContent = number(player.days_tracked);

  $("profile-first-seen").textContent =
    formatTimestamp(player.first_seen);

  $("profile-last-active").textContent =
    formatTimestamp(player.last_active);

  $("profile-updated").textContent =
    `Last recorded: ${formatTimestamp(player.last_active)}`;

  const points = player.data_points || [];

  renderPlayerChart(
    "profile-level-chart",
    points,
    "level",
    "#5488ff",
    false
  );

  renderPlayerChart(
    "profile-exp-chart",
    points,
    "exp_gained",
    "#36c9e8",
    false
  );

  renderPlayerChart(
    "profile-rank-chart",
    points,
    "rank",
    "#9a7bff",
    true
  );
}

/* ----------------------------------
   PLAYER CHARTS
---------------------------------- */

function renderPlayerChart(id, points, key, color, reverse) {
  const container = $(id);

  const valid = points.filter(point =>
    Number.isFinite(Number(point[key]))
  );

  if (valid.length < 2) {
    container.textContent = "Not enough historical data.";
    return;
  }

  const width = 600;
  const height = 180;
  const padding = 25;

  const values = valid.map(point => Number(point[key]));

  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;

  const coordinates = values.map((value, index) => {
    const x = padding +
      (index / (values.length - 1)) * (width - padding * 2);

    let normalized = (value - min) / range;

    if (reverse) normalized = 1 - normalized;

    const y = height - padding -
      normalized * (height - padding * 2);

    return `${x},${y}`;
  });

  const pointsString = coordinates.join(" ");

  container.innerHTML = `
    <svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="none">
      <defs>
        <linearGradient id="${id}-gradient" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${color}" stop-opacity="0.3"/>
          <stop offset="100%" stop-color="${color}" stop-opacity="0"/>
        </linearGradient>
      </defs>

      <line x1="${padding}" y1="${height - padding}"
        x2="${width - padding}" y2="${height - padding}"
        stroke="#2a3a55" stroke-dasharray="4 4"/>

      <polyline
        points="${padding},${height - padding} ${pointsString} ${width - padding},${height - padding}"
        fill="url(#${id}-gradient)"
        stroke="none"
      />

      <polyline
        points="${pointsString}"
        fill="none"
        stroke="${color}"
        stroke-width="2.5"
        stroke-linecap="round"
        stroke-linejoin="round"
      />

      <text x="${padding}" y="12">${shortNumber(max)}</text>
      <text x="${padding}" y="${height - 5}">${shortNumber(min)}</text>
    </svg>
  `;
}

function formatTimestamp(timestamp) {
  if (!timestamp) return "—";

  const date = new Date(
    timestamp.replace(
      /^(\d{4}-\d{2}-\d{2})_(\d{2}-\d{2}-\d{2})$/,
      "$1T$2"
    ).replace(/-/g, (match, offset, string) =>
      offset > 9 ? ":" : match
    )
  );

  if (Number.isNaN(date.getTime())) return timestamp;

  return date.toLocaleDateString("en-SG", {
    day: "numeric",
    month: "short",
    year: "numeric"
  });
}

/* ----------------------------------
   NAVIGATION
---------------------------------- */

function showDashboard() {
  $("dashboard-view").hidden = false;
  $("player-profile").hidden = true;
  $("page-title").textContent = "Server Overview";

  history.pushState({}, "", "#overview");

  window.scrollTo({ top: 0, behavior: "smooth" });
}

$("back-to-dashboard").addEventListener(
  "click",
  showDashboard
);

$("home-link").addEventListener("click", event => {
  event.preventDefault();
  showDashboard();
});

document.querySelectorAll(".nav-link").forEach(link => {
  link.addEventListener("click", () => {
    document.querySelectorAll(".nav-link").forEach(item => {
      item.classList.remove("active");
    });

    link.classList.add("active");

    const view = link.dataset.view;

    if (view === "overview") {
      showDashboard();
    } else {
      $("dashboard-view").hidden = false;
      $("player-profile").hidden = true;
      $("page-title").textContent =
        view.charAt(0).toUpperCase() + view.slice(1);
    }
  });
});

window.addEventListener("popstate", () => {
  const match = location.hash.match(/^#player\/(.+)$/);

  if (match) {
    openPlayer(decodeURIComponent(match[1]));
  } else {
    $("dashboard-view").hidden = false;
    $("player-profile").hidden = true;
    $("page-title").textContent = "Server Overview";
  }
});

/* ----------------------------------
   INITIAL LOAD
---------------------------------- */

async function initialize() {
  await loadDashboard();

  const match = location.hash.match(/^#player\/(.+)$/);

  if (match) {
    openPlayer(decodeURIComponent(match[1]));
  }
}

initialize();

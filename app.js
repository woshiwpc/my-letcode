const STORAGE_KEY = "my-letcode-hot100-v1";
const ROUND_LABELS = ["初做", "回看", "巩固", "压轴", "收官"];
const REVIEW_DELAYS = [2, 5, 10, 21];
const MS_PER_DAY = 24 * 60 * 60 * 1000;

const groups = window.LETCODE_GROUPS || [];
const problems = groups.flatMap((group, groupIndex) =>
  group.problems.map((item, itemIndex) => ({
    topic: group.topic,
    topicOrder: groupIndex + 1,
    topicIndex: itemIndex + 1,
    order: 0,
    id: String(item[0]),
    cn: item[1],
    en: item[2],
    difficulty: item[3],
    slug: item[4]
  }))
).map((problem, index) => ({ ...problem, order: index + 1 }));

const els = {
  appHeader: document.querySelector("#appHeader"),
  ownerName: document.querySelector("#ownerName"),
  defaultDate: document.querySelector("#defaultDate"),
  pageTitle: document.querySelector("#pageTitle"),
  totalChecks: document.querySelector("#totalChecks"),
  totalProgress: document.querySelector("#totalProgress"),
  startedProblems: document.querySelector("#startedProblems"),
  dueCount: document.querySelector("#dueCount"),
  completeCount: document.querySelector("#completeCount"),
  starredCount: document.querySelector("#starredCount"),
  studyDays: document.querySelector("#studyDays"),
  todayDate: document.querySelector("#todayDate"),
  todayPlan: document.querySelector("#todayPlan"),
  searchInput: document.querySelector("#searchInput"),
  topicFilter: document.querySelector("#topicFilter"),
  statusFilter: document.querySelector("#statusFilter"),
  difficultyFilter: document.querySelector("#difficultyFilter"),
  problemList: document.querySelector("#problemList"),
  emptyState: document.querySelector("#emptyState"),
  exportBtn: document.querySelector("#exportBtn"),
  importBtn: document.querySelector("#importBtn"),
  importFile: document.querySelector("#importFile"),
  resetBtn: document.querySelector("#resetBtn"),
  headerToggle: document.querySelector("#headerToggle"),
  toast: document.querySelector("#toast")
};

let state = loadState();
let toastTimer = 0;

init();

function init() {
  hydrateFilters();
  els.ownerName.value = state.ownerName || "";
  els.defaultDate.value = state.defaultDate || todayKey();
  els.todayDate.textContent = formatDate(todayKey());
  applyHeaderState();
  bindEvents();
  render();
}

function loadState() {
  const fallback = { ownerName: "", defaultDate: todayKey(), headerCollapsed: false, plans: {}, records: {} };
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    if (!parsed || typeof parsed !== "object") return fallback;
    return {
      ownerName: typeof parsed.ownerName === "string" ? parsed.ownerName : "",
      defaultDate: isDateKey(parsed.defaultDate) ? parsed.defaultDate : todayKey(),
      headerCollapsed: Boolean(parsed.headerCollapsed),
      plans: parsed.plans && typeof parsed.plans === "object" ? parsed.plans : {},
      records: parsed.records && typeof parsed.records === "object" ? parsed.records : {}
    };
  } catch {
    return fallback;
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function hydrateFilters() {
  els.topicFilter.innerHTML = '<option value="all">全部专题</option>';
  groups.forEach((group) => {
    const option = document.createElement("option");
    option.value = group.topic;
    option.textContent = group.topic;
    els.topicFilter.appendChild(option);
  });
}

function bindEvents() {
  els.ownerName.addEventListener("input", () => {
    state.ownerName = els.ownerName.value.trim();
    saveState();
    updateTitle();
  });

  els.defaultDate.addEventListener("change", () => {
    state.defaultDate = isDateKey(els.defaultDate.value) ? els.defaultDate.value : todayKey();
    els.defaultDate.value = state.defaultDate;
    saveState();
    showToast(`默认做题日期：${formatDate(state.defaultDate)}`);
  });

  els.headerToggle.addEventListener("click", () => {
    state.headerCollapsed = !state.headerCollapsed;
    saveState();
    applyHeaderState();
  });

  [els.searchInput, els.topicFilter, els.statusFilter, els.difficultyFilter].forEach((el) => {
    el.addEventListener("input", render);
    el.addEventListener("change", render);
  });

  els.problemList.addEventListener("change", (event) => {
    const dateInput = event.target.closest("input[data-date-round]");
    if (dateInput) {
      updateRoundDate(dateInput);
      return;
    }

    const checkbox = event.target.closest("input[data-round]");
    if (!checkbox) return;
    updateRoundCheck(checkbox);
  });

  els.problemList.addEventListener("input", (event) => {
    if (!event.target.classList.contains("note-input")) return;
    const row = event.target.closest("tr");
    getRecord(row.dataset.problemId).note = event.target.value;
    saveState();
  });

  els.problemList.addEventListener("click", (event) => {
    const starButton = event.target.closest(".star-button");
    if (!starButton) return;
    const row = starButton.closest("tr");
    const record = getRecord(row.dataset.problemId);
    record.starred = !record.starred;
    saveState();
    render();
  });

  els.todayPlan.addEventListener("change", (event) => {
    const select = event.target.closest("[data-plan-field]");
    if (!select) return;
    const plan = getTodayPlanState();
    if (select.dataset.planField === "review") {
      plan.reviewId = select.value;
    } else if (select.dataset.planField === "new") {
      const index = Number(select.dataset.planIndex);
      plan.newIds[index] = select.value;
    }
    saveState();
    renderTodayPlan();
  });

  els.todayPlan.addEventListener("click", (event) => {
    const resetButton = event.target.closest("[data-plan-reset]");
    if (!resetButton) return;
    state.plans[todayKey()] = createEmptyPlan();
    saveState();
    renderTodayPlan();
    showToast("今日计划已恢复自动推荐");
  });

  els.exportBtn.addEventListener("click", exportProgress);
  els.importBtn.addEventListener("click", () => els.importFile.click());
  els.importFile.addEventListener("change", importProgress);
  els.resetBtn.addEventListener("click", resetProgress);
}

function applyHeaderState() {
  els.appHeader.classList.toggle("is-collapsed", Boolean(state.headerCollapsed));
  els.headerToggle.textContent = state.headerCollapsed ? "展开" : "收起";
  els.headerToggle.setAttribute("aria-expanded", String(!state.headerCollapsed));
}

function updateRoundCheck(checkbox) {
  const row = checkbox.closest("tr");
  const record = getRecord(row.dataset.problemId);
  const round = Number(checkbox.dataset.round);
  const selectedDate = isDateKey(els.defaultDate.value) ? els.defaultDate.value : todayKey();

  if (checkbox.checked) {
    for (let index = 0; index <= round; index += 1) {
      record.rounds[index] = true;
      if (!isDateKey(record.dates[index])) record.dates[index] = selectedDate;
    }
  } else {
    for (let index = round; index < ROUND_LABELS.length; index += 1) {
      record.rounds[index] = false;
      record.dates[index] = "";
    }
  }

  saveState();
  render();
}

function updateRoundDate(dateInput) {
  const row = dateInput.closest("tr");
  const record = getRecord(row.dataset.problemId);
  const round = Number(dateInput.dataset.dateRound);
  const value = isDateKey(dateInput.value) ? dateInput.value : todayKey();

  for (let index = 0; index <= round; index += 1) {
    record.rounds[index] = true;
    if (!isDateKey(record.dates[index])) record.dates[index] = value;
  }
  record.dates[round] = value;

  saveState();
  render();
}

function getRecord(id) {
  if (!state.records[id]) {
    state.records[id] = {
      rounds: Array(ROUND_LABELS.length).fill(false),
      dates: Array(ROUND_LABELS.length).fill(""),
      note: "",
      starred: false
    };
  }

  const record = state.records[id];
  if (!Array.isArray(record.rounds)) record.rounds = Array(ROUND_LABELS.length).fill(false);
  if (!Array.isArray(record.dates)) record.dates = Array(ROUND_LABELS.length).fill("");
  while (record.rounds.length < ROUND_LABELS.length) record.rounds.push(false);
  while (record.dates.length < ROUND_LABELS.length) record.dates.push("");
  record.rounds = record.rounds.slice(0, ROUND_LABELS.length).map(Boolean);
  record.dates = record.dates.slice(0, ROUND_LABELS.length).map((value, index) => {
    if (record.rounds[index] && !isDateKey(value)) return todayKey();
    return isDateKey(value) ? value : "";
  });
  record.note = typeof record.note === "string" ? record.note : "";
  record.starred = Boolean(record.starred);
  return record;
}

function render() {
  updateTitle();
  renderStats();
  renderTodayPlan();
  renderProblemList();
}

function updateTitle() {
  const owner = state.ownerName || "我的";
  els.pageTitle.textContent = `${owner} Hot 100 训练台`;
  document.title = `${owner} Hot 100 训练台`;
}

function renderStats() {
  const totalRounds = problems.length * ROUND_LABELS.length;
  const checkedRounds = problems.reduce((sum, problem) => sum + completedRounds(problem.id), 0);
  const started = problems.filter((problem) => completedRounds(problem.id) > 0).length;
  const complete = problems.filter((problem) => completedRounds(problem.id) === ROUND_LABELS.length).length;
  const due = problems.filter((problem) => reviewInfo(problem).isDue).length;
  const starred = problems.filter((problem) => getRecord(problem.id).starred).length;
  const studyDates = new Set();

  problems.forEach((problem) => {
    const record = getRecord(problem.id);
    record.dates.forEach((date, index) => {
      if (record.rounds[index] && date) studyDates.add(date);
    });
  });

  els.totalChecks.textContent = `${checkedRounds}/${totalRounds}`;
  els.totalProgress.style.width = `${Math.round((checkedRounds / totalRounds) * 100)}%`;
  els.startedProblems.textContent = `${started}/${problems.length} 题已开始`;
  els.dueCount.textContent = due;
  els.completeCount.textContent = complete;
  els.starredCount.textContent = starred;
  els.studyDays.textContent = studyDates.size;
}

function renderTodayPlan() {
  const dueItems = problems
    .map((problem) => ({ problem, info: reviewInfo(problem) }))
    .filter((item) => item.info.isDue)
    .sort((a, b) => {
      const byDate = (a.info.date || "").localeCompare(b.info.date || "");
      return byDate || a.problem.order - b.problem.order;
    });
  const autoNewItems = problems.filter((problem) => completedRounds(problem.id) === 0).slice(0, 3);
  const plan = getTodayPlanState();
  const reviewProblem = resolvePlanProblem(plan.reviewId, dueItems[0]?.problem || null);
  const newItems = resolveNewPlanProblems(plan.newIds, autoNewItems);
  const reviewCards = reviewProblem
    ? renderPlanCard(reviewProblem, reviewInfo(reviewProblem), true)
    : renderEmptyPlan("没有安排复习", "可以在下拉框里指定一道题");
  const newCards = newItems.length
    ? newItems.map((problem) => renderPlanCard(problem, reviewInfo(problem), false)).join("")
    : renderEmptyPlan("新题已清空", "Hot 100 已全部至少开始");

  els.todayPlan.innerHTML = `
    <div class="plan-controls">
      <div class="plan-select-wrap">
        <label class="field-label" for="reviewPlanSelect">复习题</label>
        <select id="reviewPlanSelect" data-plan-field="review">
          ${renderPlanOptions(plan.reviewId, dueItems.map((item) => item.problem), "自动推荐", "今天不复习")}
        </select>
      </div>
      ${[0, 1, 2].map((index) => `
        <div class="plan-select-wrap">
          <label class="field-label" for="newPlanSelect${index}">新题 ${index + 1}</label>
          <select id="newPlanSelect${index}" data-plan-field="new" data-plan-index="${index}">
            ${renderPlanOptions(plan.newIds[index], autoNewItems, "自动推荐", "不安排")}
          </select>
        </div>
      `).join("")}
      <button class="button plan-reset" type="button" data-plan-reset>恢复自动</button>
    </div>
    <div class="plan-column">
      <p class="plan-heading">复习 1 道</p>
      <div class="plan-items">${reviewCards}</div>
    </div>
    <div class="plan-column">
      <p class="plan-heading">新题 2 到 3 道</p>
      <div class="plan-items">${newCards}</div>
    </div>
  `;
}

function createEmptyPlan() {
  return { reviewId: "auto", newIds: ["auto", "auto", "auto"] };
}

function getTodayPlanState() {
  if (!state.plans || typeof state.plans !== "object") state.plans = {};
  const key = todayKey();
  if (!state.plans[key]) state.plans[key] = createEmptyPlan();
  const plan = state.plans[key];
  if (typeof plan.reviewId !== "string") plan.reviewId = "auto";
  if (!Array.isArray(plan.newIds)) plan.newIds = ["auto", "auto", "auto"];
  while (plan.newIds.length < 3) plan.newIds.push("auto");
  plan.newIds = plan.newIds.slice(0, 3).map((id) => typeof id === "string" ? id : "auto");
  return plan;
}

function resolvePlanProblem(value, fallback) {
  if (value === "none") return null;
  if (value && value !== "auto") return problems.find((problem) => problem.id === value) || fallback;
  return fallback;
}

function resolveNewPlanProblems(values, autoCandidates) {
  const used = new Set();
  const result = [];

  values.forEach((value) => {
    if (value === "none") return;
    if (value && value !== "auto") {
      const selected = problems.find((problem) => problem.id === value);
      if (selected && !used.has(selected.id)) {
        used.add(selected.id);
        result.push(selected);
      }
      return;
    }

    const nextAuto = autoCandidates.find((problem) => !used.has(problem.id));
    if (nextAuto) {
      used.add(nextAuto.id);
      result.push(nextAuto);
    }
  });

  return result;
}

function renderPlanOptions(selected, preferredProblems, autoLabel, noneLabel) {
  const preferredIds = new Set(preferredProblems.map((problem) => problem.id));
  const selectedValue = selected || "auto";
  const options = [
    `<option value="auto" ${selectedValue === "auto" ? "selected" : ""}>${autoLabel}</option>`,
    `<option value="none" ${selectedValue === "none" ? "selected" : ""}>${noneLabel}</option>`
  ];

  const preferred = preferredProblems
    .filter(Boolean)
    .map((problem) => renderProblemOption(problem, selectedValue));
  if (preferred.length) {
    options.push(`<optgroup label="推荐">${preferred.join("")}</optgroup>`);
  }

  const rest = problems
    .filter((problem) => !preferredIds.has(problem.id))
    .map((problem) => renderProblemOption(problem, selectedValue));
  options.push(`<optgroup label="全部题目">${rest.join("")}</optgroup>`);
  return options.join("");
}

function renderProblemOption(problem, selectedValue) {
  const done = completedRounds(problem.id);
  const label = `${problem.order}. ${problem.cn}（${problem.topic} / ${done}轮）`;
  return `<option value="${problem.id}" ${selectedValue === problem.id ? "selected" : ""}>${escapeHTML(label)}</option>`;
}

function renderProblemList() {
  const filters = getFilters();
  let visibleCount = 0;
  els.problemList.innerHTML = "";

  groups.forEach((group, groupIndex) => {
    if (filters.topic !== "all" && filters.topic !== group.topic) return;

    const topicProblems = problems.filter((problem) => problem.topic === group.topic);
    const visibleProblems = topicProblems.filter((problem) => matchesFilters(problem, filters));
    if (!visibleProblems.length) return;

    visibleCount += visibleProblems.length;
    els.problemList.appendChild(renderTopic(group, groupIndex, topicProblems, visibleProblems));
  });

  els.emptyState.hidden = visibleCount !== 0;
}

function renderTopic(group, groupIndex, topicProblems, visibleProblems) {
  const topicStarted = topicProblems.filter((problem) => completedRounds(problem.id) > 0).length;
  const topicChecks = topicProblems.reduce((sum, problem) => sum + completedRounds(problem.id), 0);
  const topicTotal = topicProblems.length * ROUND_LABELS.length;
  const section = document.createElement("section");
  section.className = "topic-block";
  section.innerHTML = `
    <div class="topic-head">
      <div class="topic-title">
        <span class="topic-index">${String(groupIndex + 1).padStart(2, "0")}</span>
        <h3>${escapeHTML(group.topic)}</h3>
      </div>
      <div class="topic-meta">
        <span>${topicStarted}/${topicProblems.length} 题已开始</span>
        <div class="mini-track" aria-hidden="true"><span style="width: ${Math.round((topicChecks / topicTotal) * 100)}%"></span></div>
      </div>
    </div>
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th class="order-cell">序号</th>
            <th>题目</th>
            <th>难度</th>
            <th class="rounds">轮次和日期</th>
            <th>下次复习</th>
            <th>备注</th>
          </tr>
        </thead>
        <tbody></tbody>
      </table>
    </div>
  `;

  const tbody = section.querySelector("tbody");
  visibleProblems.forEach((problem) => {
    tbody.appendChild(renderProblemRow(problem));
  });
  return section;
}

function renderProblemRow(problem) {
  const record = getRecord(problem.id);
  const info = reviewInfo(problem);
  const row = document.createElement("tr");
  row.dataset.problemId = problem.id;
  row.className = [
    info.isDue ? "is-due" : "",
    info.status === "complete" ? "is-complete" : ""
  ].filter(Boolean).join(" ");

  row.innerHTML = `
    <td class="order-cell">${problem.order}</td>
    <td class="title-cell">
      <div class="row-title-line">
        <button class="star-button ${record.starred ? "is-on" : ""}" type="button" title="${record.starred ? "取消收藏" : "收藏重点"}" aria-label="${record.starred ? "取消收藏" : "收藏重点"}">${record.starred ? "★" : "☆"}</button>
        <a class="problem-link" href="${leetcodeUrl(problem.slug)}" target="_blank" rel="noopener">
          <span class="problem-cn">${problem.id}. ${escapeHTML(problem.cn)}</span>
          <span class="problem-en">${escapeHTML(problem.en)}</span>
        </a>
      </div>
    </td>
    <td><span class="difficulty ${difficultyClass(problem.difficulty)}">${difficultyText(problem.difficulty)}</span></td>
    <td class="rounds">
      <div class="round-grid">
        ${ROUND_LABELS.map((label, index) => renderRoundControl(problem, record, label, index)).join("")}
      </div>
    </td>
    <td class="next-cell ${info.isDue ? "due" : ""} ${info.status === "complete" ? "complete" : ""}">
      <div class="next-box">
        <strong>${escapeHTML(info.label)}</strong>
        ${info.date ? `<span>${formatDate(info.date)}</span>` : ""}
      </div>
    </td>
    <td><input class="note-input" type="text" value="${escapeAttr(record.note)}" placeholder="错因 / 模板 / 关键点"></td>
  `;
  return row;
}

function renderRoundControl(problem, record, label, index) {
  const done = record.rounds[index];
  const date = done ? record.dates[index] : "";
  return `
    <div class="round-unit ${done ? "is-done" : ""}">
      <label class="round-check" title="${label}">
        <input type="checkbox" data-round="${index}" ${done ? "checked" : ""}>
        <span>R${index + 1}</span>
      </label>
      <input class="round-date" type="date" data-date-round="${index}" value="${escapeAttr(date)}" ${done ? "" : "disabled"} aria-label="${escapeAttr(`${problem.cn} ${label}日期`)}">
    </div>
  `;
}

function getFilters() {
  return {
    query: els.searchInput.value.trim().toLowerCase(),
    topic: els.topicFilter.value,
    status: els.statusFilter.value,
    difficulty: els.difficultyFilter.value
  };
}

function matchesFilters(problem, filters) {
  const record = getRecord(problem.id);
  const info = reviewInfo(problem);
  const doneCount = completedRounds(problem.id);
  const haystack = `${problem.id} ${problem.cn} ${problem.en} ${problem.topic} ${record.note}`.toLowerCase();
  const queryMatch = !filters.query || haystack.includes(filters.query);
  const difficultyMatch = filters.difficulty === "all" || problem.difficulty === filters.difficulty;
  const statusMatch =
    filters.status === "all" ||
    (filters.status === "due" && info.isDue) ||
    (filters.status === "not-started" && doneCount === 0) ||
    (filters.status === "active" && doneCount > 0 && doneCount < ROUND_LABELS.length) ||
    (filters.status === "complete" && doneCount === ROUND_LABELS.length) ||
    (filters.status === "starred" && record.starred);

  return queryMatch && difficultyMatch && statusMatch;
}

function renderPlanCard(problem, info, primary) {
  const label = info.status === "not-started"
    ? `${problem.topic} / 新题`
    : `${problem.topic} / 第 ${info.nextRound} 轮 / ${info.label}`;
  const badge = info.status === "not-started" ? "新题" : `R${info.nextRound}`;

  return `
    <a class="plan-card ${primary ? "primary" : ""}" href="${leetcodeUrl(problem.slug)}" target="_blank" rel="noopener">
      <div>
        <strong>${problem.order}. ${escapeHTML(problem.cn)}</strong>
        <span>${escapeHTML(label)}</span>
      </div>
      <em class="plan-badge">${badge}</em>
    </a>
  `;
}

function renderEmptyPlan(title, detail) {
  return `
    <div class="plan-card">
      <div>
        <strong>${escapeHTML(title)}</strong>
        <span>${escapeHTML(detail)}</span>
      </div>
      <em class="plan-badge">OK</em>
    </div>
  `;
}

function reviewInfo(problem) {
  const doneCount = completedRounds(problem.id);
  const record = getRecord(problem.id);

  if (doneCount === 0) {
    return { status: "not-started", label: "未开始", isDue: false, nextRound: 1, date: "" };
  }

  if (doneCount >= ROUND_LABELS.length) {
    return { status: "complete", label: "完成", isDue: false, nextRound: ROUND_LABELS.length, date: "" };
  }

  const latestDate = record.dates[doneCount - 1] || todayKey();
  const dueDate = addDays(latestDate, REVIEW_DELAYS[doneCount - 1]);
  const diff = dayDiff(todayKey(), dueDate);

  if (diff < 0) {
    return { status: "due", label: `逾期 ${Math.abs(diff)} 天`, isDue: true, nextRound: doneCount + 1, date: dueDate };
  }

  if (diff === 0) {
    return { status: "due", label: "今天", isDue: true, nextRound: doneCount + 1, date: dueDate };
  }

  return { status: "scheduled", label: `${diff} 天后`, isDue: false, nextRound: doneCount + 1, date: dueDate };
}

function completedRounds(id) {
  return getRecord(id).rounds.filter(Boolean).length;
}

function todayKey() {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function isDateKey(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value || ""));
}

function fromKey(key) {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function addDays(key, days) {
  const date = fromKey(key);
  date.setDate(date.getDate() + days);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function dayDiff(from, to) {
  return Math.round((fromKey(to) - fromKey(from)) / MS_PER_DAY);
}

function formatDate(key) {
  const [year, month, day] = key.split("-");
  return `${year}.${month}.${day}`;
}

function leetcodeUrl(slug) {
  return `https://leetcode.cn/problems/${slug}/`;
}

function difficultyClass(difficulty) {
  return difficulty === "Easy" ? "easy" : difficulty === "Medium" ? "medium" : "hard";
}

function difficultyText(difficulty) {
  return difficulty === "Easy" ? "简单" : difficulty === "Medium" ? "中等" : "困难";
}

function exportProgress() {
  saveState();
  const payload = {
    app: "my-letcode-hot100",
    exportedAt: new Date().toISOString(),
    data: state
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `my-letcode-progress-${todayKey()}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  showToast("进度已导出");
}

function importProgress(event) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(String(reader.result || "{}"));
      const imported = parsed.data || parsed;
      if (!imported || typeof imported !== "object" || !imported.records) {
        throw new Error("invalid");
      }
      state = {
        ownerName: typeof imported.ownerName === "string" ? imported.ownerName : state.ownerName,
        defaultDate: isDateKey(imported.defaultDate) ? imported.defaultDate : todayKey(),
        headerCollapsed: Boolean(imported.headerCollapsed),
        plans: imported.plans && typeof imported.plans === "object" ? imported.plans : {},
        records: imported.records && typeof imported.records === "object" ? imported.records : {}
      };
      els.ownerName.value = state.ownerName || "";
      els.defaultDate.value = state.defaultDate || todayKey();
      applyHeaderState();
      saveState();
      render();
      showToast("进度已导入");
    } catch {
      showToast("导入失败，请选择正确的进度 JSON");
    } finally {
      els.importFile.value = "";
    }
  };
  reader.readAsText(file);
}

function resetProgress() {
  if (!confirm("确定清空所有勾选、收藏和备注吗？")) return;
  state = {
    ownerName: state.ownerName || "",
    defaultDate: els.defaultDate.value || todayKey(),
    headerCollapsed: Boolean(state.headerCollapsed),
    plans: {},
    records: {}
  };
  saveState();
  render();
  showToast("进度已清空");
}

function showToast(message) {
  window.clearTimeout(toastTimer);
  els.toast.textContent = message;
  els.toast.classList.add("show");
  toastTimer = window.setTimeout(() => {
    els.toast.classList.remove("show");
  }, 2200);
}

function escapeHTML(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function escapeAttr(value) {
  return escapeHTML(value).replace(/"/g, "&quot;");
}

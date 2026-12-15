(() => {
  "use strict";

  const STORAGE_KEY = "rike.days.v1";
  const VALID_STATUSES = new Set(["done", "missed"]);
  const HABITS = [
    {
      id: "morning",
      title: "早晨随身听",
      moment: "晨间 · 唤醒",
      caption: "戴上耳机，听 5 分钟也算",
      icon: "i-earphones",
      className: "habit--morning"
    },
    {
      id: "noon",
      title: "午间冥想",
      moment: "午间 · 归心",
      caption: "闭眼三次深呼吸，也算",
      icon: "i-breath",
      className: "habit--noon"
    },
    {
      id: "evening",
      title: "傍晚跑步 / 运动",
      moment: "傍晚 · 舒展",
      caption: "散步 10 分钟，也算运动",
      icon: "i-motion",
      className: "habit--evening"
    },
    {
      id: "night",
      title: "夜晚复盘",
      moment: "入夜 · 收心",
      caption: "写下一句话，也算复盘",
      icon: "i-review",
      className: "habit--night"
    }
  ];

  const MONTH_NAMES = [
    "一月", "二月", "三月", "四月", "五月", "六月",
    "七月", "八月", "九月", "十月", "十一月", "十二月"
  ];
  const WEEKDAY_NAMES = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
  const HERO_MESSAGES = [
    "今天，从第一颗星开始。",
    "第一颗星亮了，已经很好。",
    "两颗星并排，节奏慢慢成形。",
    "三颗星连成线，今天正发光。",
    "四刻都亮了，今天圆满收束。"
  ];
  const STAR_GLYPH = "✦";

  const dom = {
    views: [...document.querySelectorAll(".view")],
    navItems: [...document.querySelectorAll(".nav-item")],
    todayKicker: document.querySelector("#todayKicker"),
    todayMonth: document.querySelector("#todayMonth"),
    todayDay: document.querySelector("#todayDay"),
    todayWeek: document.querySelector("#todayWeek"),
    todayStarCount: document.querySelector("#todayStarCount"),
    heroDayNumber: document.querySelector("#heroDayNumber"),
    todayConstellation: document.querySelector("#todayConstellation"),
    todayMessage: document.querySelector("#todayMessage"),
    todayHabits: document.querySelector("#todayHabits"),
    calendarGrid: document.querySelector("#calendarGrid"),
    calendarYear: document.querySelector("#calendarYear"),
    calendarMonth: document.querySelector("#calendarMonth"),
    prevMonth: document.querySelector("#prevMonth"),
    nextMonth: document.querySelector("#nextMonth"),
    monthStars: document.querySelector("#monthStars"),
    monthRecordedDays: document.querySelector("#monthRecordedDays"),
    selectedDayLabel: document.querySelector("#selectedDayLabel"),
    selectedDayTitle: document.querySelector("#selectedDayTitle"),
    selectedDayScore: document.querySelector("#selectedDayScore"),
    selectedHabits: document.querySelector("#selectedHabits"),
    selectedDayTip: document.querySelector("#selectedDayTip"),
    totalStars: document.querySelector("#totalStars"),
    totalRecordedDays: document.querySelector("#totalRecordedDays"),
    currentStarStreak: document.querySelector("#currentStarStreak"),
    weekStrip: document.querySelector("#weekStrip"),
    rhythmList: document.querySelector("#rhythmList"),
    settingsButton: document.querySelector("#settingsButton"),
    openBackupButton: document.querySelector("#openBackupButton"),
    settingsDialog: document.querySelector("#settingsDialog"),
    closeSettingsButton: document.querySelector("#closeSettingsButton"),
    installButton: document.querySelector("#installButton"),
    exportButton: document.querySelector("#exportButton"),
    importButton: document.querySelector("#importButton"),
    importFile: document.querySelector("#importFile"),
    resetButton: document.querySelector("#resetButton"),
    toast: document.querySelector("#toast")
  };

  let state = loadState();
  let activeView = "today";
  let knownToday = dateKey(new Date());
  let selectedDate = knownToday;
  let calendarCursor = firstOfMonth(new Date());
  let deferredInstallPrompt = null;
  let toastTimer = 0;
  let storageWarningShown = false;

  function emptyState() {
    return { version: 1, days: {} };
  }

  function pad(value) {
    return String(value).padStart(2, "0");
  }

  function dateKey(date) {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }

  function parseDateKey(key) {
    const [year, month, day] = key.split("-").map(Number);
    return new Date(year, month - 1, day, 12, 0, 0, 0);
  }

  function firstOfMonth(date) {
    return new Date(date.getFullYear(), date.getMonth(), 1, 12, 0, 0, 0);
  }

  function addDays(date, amount) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate() + amount, 12, 0, 0, 0);
  }

  function currentTodayKey() {
    return dateKey(new Date());
  }

  function isFutureDate(key) {
    return key > currentTodayKey();
  }

  function isValidDateKey(key) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
    const parsed = parseDateKey(key);
    return !Number.isNaN(parsed.getTime()) && dateKey(parsed) === key;
  }

  function normalizeState(input) {
    if (!input || typeof input !== "object" || !input.days || typeof input.days !== "object" || Array.isArray(input.days)) {
      return null;
    }

    const normalized = emptyState();
    const keys = Object.keys(input.days);
    if (keys.length > 20000) return null;

    for (const key of keys) {
      if (!isValidDateKey(key)) continue;
      const sourceDay = input.days[key];
      if (!sourceDay || typeof sourceDay !== "object" || Array.isArray(sourceDay)) continue;

      const cleanDay = {};
      for (const habit of HABITS) {
        if (VALID_STATUSES.has(sourceDay[habit.id])) {
          cleanDay[habit.id] = sourceDay[habit.id];
        }
      }
      if (Object.keys(cleanDay).length) normalized.days[key] = cleanDay;
    }
    return normalized;
  }

  function loadState() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return emptyState();
      const parsed = JSON.parse(raw);
      return normalizeState(parsed) || emptyState();
    } catch (error) {
      console.warn("日刻：无法读取本地记录。", error);
      return emptyState();
    }
  }

  function persistState() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (error) {
      console.warn("日刻：无法写入本地记录。", error);
      if (!storageWarningShown) {
        storageWarningShown = true;
        showToast("此浏览器未允许本地保存，关闭页面后记录可能会丢失");
      }
    }
  }

  function statusFor(key, habitId) {
    return state.days[key]?.[habitId] || null;
  }

  function daySummary(key) {
    const summary = { done: 0, missed: 0, recorded: 0 };
    for (const habit of HABITS) {
      const status = statusFor(key, habit.id);
      if (status === "done") summary.done += 1;
      if (status === "missed") summary.missed += 1;
      if (status) summary.recorded += 1;
    }
    return summary;
  }

  function iconMarkup(iconId) {
    return `<svg aria-hidden="true"><use href="#${iconId}"></use></svg>`;
  }

  function habitCardMarkup(habit, key, changed = null) {
    const status = statusFor(key, habit.id);
    const isDone = status === "done";
    const isMissed = status === "missed";
    const statusText = isDone ? "已完成，再点一次撤回" : "标记为完成";
    const missedText = isMissed ? "已记为没做，再点一次撤回" : "标记为没做";
    const isNew = changed && changed.key === key && changed.habitId === habit.id;

    return `
      <article class="habit-card ${habit.className}${isNew ? " is-new" : ""}" data-status="${status || "none"}" data-habit-card="${habit.id}">
        <span class="habit-symbol" aria-hidden="true">${iconMarkup(habit.icon)}</span>
        <div class="habit-copy">
          <p class="habit-moment">${habit.moment}</p>
          <h4>${habit.title}</h4>
          <p class="habit-caption">${habit.caption}</p>
        </div>
        <div class="habit-actions" role="group" aria-label="${habit.title}的状态">
          <button class="state-button state-button--done" type="button"
            data-state-action="done" data-date="${key}" data-habit="${habit.id}"
            aria-label="${habit.title}：${statusText}" aria-pressed="${isDone}" title="完成">
            ${iconMarkup("i-check")}<span class="sr-only">完成</span>
          </button>
          <button class="state-button state-button--missed" type="button"
            data-state-action="missed" data-date="${key}" data-habit="${habit.id}"
            aria-label="${habit.title}：${missedText}" aria-pressed="${isMissed}" title="没做">
            ${iconMarkup("i-circle")}<span class="sr-only">没做</span>
          </button>
        </div>
      </article>`;
  }

  function renderHabitList(container, key, changed = null) {
    container.innerHTML = HABITS.map((habit) => habitCardMarkup(habit, key, changed)).join("");
  }

  function renderTodayHero(changed = null) {
    const now = new Date();
    const key = dateKey(now);
    const summary = daySummary(key);
    const nowIsNewlyDone = changed && changed.key === key && changed.status === "done";

    dom.todayKicker.textContent = `今日手账 · ${WEEKDAY_NAMES[now.getDay()]}`;
    dom.todayMonth.textContent = `${now.getMonth() + 1}月`;
    dom.todayDay.textContent = String(now.getDate());
    dom.todayWeek.textContent = WEEKDAY_NAMES[now.getDay()];
    dom.heroDayNumber.textContent = String(now.getDate());
    dom.todayStarCount.textContent = String(summary.done);
    dom.todayMessage.textContent = HERO_MESSAGES[summary.done];

    const points = [
      { x: 33, y: 72 },
      { x: 132, y: 34 },
      { x: 252, y: 67 },
      { x: 363, y: 26 }
    ];
    const path = "M33 72 C82 68 94 36 132 34 S203 86 252 67 S307 42 363 26";
    const stars = HABITS.map((habit, index) => {
      const lit = statusFor(key, habit.id) === "done";
      const justLit = lit && nowIsNewlyDone && changed.habitId === habit.id;
      return `<span class="orbit-star${lit ? " is-lit" : ""}${justLit ? " is-new" : ""}" style="--x:${(points[index].x / 400) * 100}%;--y:${points[index].y}px">
        <svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 2c1.8 13.1 7.7 20 22 22-14.3 2-20.2 8.9-22 22C22.2 32.9 16.3 26 2 24 16.3 22 22.2 15.1 24 2Z"/></svg>
      </span>`;
    }).join("");

    dom.todayConstellation.innerHTML = `
      <svg class="constellation__path" viewBox="0 0 400 104" preserveAspectRatio="none" aria-hidden="true">
        <path d="${path}"></path>
      </svg>${stars}`;
  }

  function renderToday(changed = null) {
    renderTodayHero(changed);
    renderHabitList(dom.todayHabits, currentTodayKey(), changed);
  }

  function renderDayDetail() {
    const key = selectedDate;
    const date = parseDateKey(key);
    const today = currentTodayKey();
    const summary = daySummary(key);
    const dayWord = key === today ? "今天" : key === dateKey(addDays(new Date(), -1)) ? "昨天" : WEEKDAY_NAMES[date.getDay()];

    dom.selectedDayLabel.textContent = `${date.getMonth() + 1}月${date.getDate()}日 · ${dayWord}`;
    dom.selectedDayTitle.textContent = key === today ? "今天的四刻" : "这一天的四刻";
    dom.selectedDayScore.setAttribute("aria-label", `已完成 ${summary.done} 项，获得 ${summary.done} 颗星`);
    dom.selectedDayScore.innerHTML = Array.from({ length: 4 }, (_, index) =>
      `<span class="score-star${index < summary.done ? "" : " score-star--empty"}" aria-hidden="true">${STAR_GLYPH}</span>`
    ).join("");

    renderHabitList(dom.selectedHabits, key);

    if (summary.recorded === 0) {
      dom.selectedDayTip.textContent = "还没有记录也没关系，想起来时再补一笔。";
    } else if (summary.done === 4) {
      dom.selectedDayTip.textContent = "四刻都已完成，这一页有四个亮点。";
    } else if (summary.missed > 0) {
      dom.selectedDayTip.textContent = `完成 ${summary.done} 项，记下 ${summary.missed} 项没做。每完成一项，就有一颗星。`;
    } else {
      dom.selectedDayTip.textContent = `已经点亮 ${summary.done} 颗星。留白的那几项，等你想起来再记。`;
    }
  }

  function renderCalendar() {
    const today = currentTodayKey();
    const todayDate = parseDateKey(today);
    const year = calendarCursor.getFullYear();
    const monthIndex = calendarCursor.getMonth();
    const daysInMonth = new Date(year, monthIndex + 1, 0, 12).getDate();
    const leadingBlanks = (new Date(year, monthIndex, 1, 12).getDay() + 6) % 7;
    const atCurrentMonth = year === todayDate.getFullYear() && monthIndex === todayDate.getMonth();

    dom.calendarYear.textContent = String(year);
    dom.calendarMonth.textContent = MONTH_NAMES[monthIndex];
    dom.nextMonth.disabled = atCurrentMonth;
    dom.prevMonth.setAttribute("aria-label", `查看 ${year} 年 ${monthIndex === 0 ? 12 : monthIndex} 月`);
    dom.nextMonth.setAttribute("aria-label", `查看 ${year} 年 ${monthIndex === 11 ? 1 : monthIndex + 2} 月`);

    let monthStars = 0;
    let recordedDays = 0;
    const cells = [];

    for (let index = 0; index < leadingBlanks; index += 1) {
      cells.push('<span class="calendar-blank" aria-hidden="true"></span>');
    }

    for (let day = 1; day <= daysInMonth; day += 1) {
      const key = `${year}-${pad(monthIndex + 1)}-${pad(day)}`;
      const summary = daySummary(key);
      const future = key > today;
      const selected = key === selectedDate;
      const isToday = key === today;
      const weekDayIndex = (leadingBlanks + day - 1) % 7;
      const weekend = weekDayIndex >= 5;
      const marks = HABITS.map((habit) => {
        const status = statusFor(key, habit.id);
        const modifier = status === "done" ? "star" : status === "missed" ? "missed" : "none";
        return `<i class="mini-mark mini-mark--${modifier}" aria-hidden="true"></i>`;
      }).join("");

      monthStars += summary.done;
      if (summary.recorded > 0) recordedDays += 1;

      const dateLabel = `${monthIndex + 1}月${day}日${isToday ? "，今天" : ""}`;
      const recordLabel = future
        ? "，尚未到来"
        : `，完成 ${summary.done} 项，未完成 ${summary.missed} 项，未记录 ${4 - summary.recorded} 项`;

      cells.push(`
        <button class="calendar-day${selected ? " is-selected" : ""}${isToday ? " is-today" : ""}${weekend ? " is-weekend" : ""}${summary.recorded ? " has-record" : ""}${future ? " is-future" : ""}"
          type="button" data-calendar-date="${key}" aria-label="${dateLabel}${recordLabel}" aria-pressed="${selected}"${future ? " disabled" : ""}>
          <span class="day-number">${day}</span>
          <span class="day-marks" aria-hidden="true">${marks}</span>
        </button>`);
    }

    const totalCells = leadingBlanks + daysInMonth;
    const trailingBlanks = (7 - (totalCells % 7)) % 7;
    for (let index = 0; index < trailingBlanks; index += 1) {
      cells.push('<span class="calendar-blank" aria-hidden="true"></span>');
    }

    dom.monthStars.textContent = String(monthStars);
    dom.monthRecordedDays.textContent = String(recordedDays);
    dom.calendarGrid.innerHTML = cells.join("");
    renderDayDetail();
  }

  function totalStats() {
    let stars = 0;
    let recordedDays = 0;
    for (const key of Object.keys(state.days)) {
      const summary = daySummary(key);
      stars += summary.done;
      if (summary.recorded > 0) recordedDays += 1;
    }

    const today = parseDateKey(currentTodayKey());
    let cursor = daySummary(dateKey(today)).done > 0 ? today : addDays(today, -1);
    let streak = 0;
    while (daySummary(dateKey(cursor)).done > 0) {
      streak += 1;
      cursor = addDays(cursor, -1);
    }
    return { stars, recordedDays, streak };
  }

  function renderFootprints() {
    const stats = totalStats();
    dom.totalStars.textContent = String(stats.stars);
    dom.totalRecordedDays.textContent = String(stats.recordedDays);
    dom.currentStarStreak.textContent = String(stats.streak);

    const today = parseDateKey(currentTodayKey());
    dom.weekStrip.innerHTML = Array.from({ length: 7 }, (_, index) => {
      const date = addDays(today, index - 6);
      const key = dateKey(date);
      const summary = daySummary(key);
      const hasStar = summary.done > 0;
      const isToday = key === dateKey(today);
      const weekName = index === 6 ? "今天" : WEEKDAY_NAMES[date.getDay()];
      const countText = hasStar ? `${summary.done} 颗星` : summary.recorded > 0 ? "0 颗星" : "留白";
      return `
        <div class="week-day${hasStar ? " week-day--has-star" : ""}${isToday ? " is-today" : ""}" aria-label="${date.getMonth() + 1}月${date.getDate()}日 ${weekName}，${hasStar ? `点亮 ${summary.done} 颗星` : summary.recorded > 0 ? "有记录，未完成" : "未记录"}">
          <span class="week-day__name">${weekName}</span>
          <span class="week-day__orb">${date.getDate()}</span>
          <span class="week-day__count">${countText}</span>
        </div>`;
    }).join("");

    dom.rhythmList.innerHTML = HABITS.map((habit) => {
      let doneCount = 0;
      const dots = Array.from({ length: 14 }, (_, index) => {
        const date = addDays(today, index - 13);
        const key = dateKey(date);
        const status = statusFor(key, habit.id);
        if (status === "done") doneCount += 1;
        const statusClass = status ? ` is-${status}` : "";
        const statusText = status === "done" ? "完成" : status === "missed" ? "未完成" : "未记录";
        return `<span class="rhythm-dot${statusClass}" title="${date.getMonth() + 1}月${date.getDate()}日：${statusText}" aria-hidden="true"></span>`;
      }).join("");

      return `
        <div class="rhythm-row ${habit.className}" aria-label="${habit.title}，最近 14 天完成 ${doneCount} 次">
          <span class="rhythm-row__icon" aria-hidden="true">${iconMarkup(habit.icon)}</span>
          <div>
            <div class="rhythm-row__top">
              <span class="rhythm-row__name">${habit.title}</span>
              <span class="rhythm-row__count"><strong>${doneCount}</strong> 次</span>
            </div>
            <div class="rhythm-days" aria-hidden="true">${dots}</div>
          </div>
        </div>`;
    }).join("");
  }

  function renderCurrentView(changed = null) {
    if (activeView === "today") renderToday(changed);
    if (activeView === "calendar") renderCalendar();
    if (activeView === "footprints") renderFootprints();
  }

  function renderAll(changed = null) {
    renderTodayHero(changed);
    renderHabitList(dom.todayHabits, currentTodayKey(), changed);
    renderCalendar();
    renderFootprints();
  }

  function setStatus(key, habitId, clickedStatus) {
    if (isFutureDate(key)) return;
    const current = statusFor(key, habitId);
    const next = current === clickedStatus ? null : clickedStatus;
    const day = { ...(state.days[key] || {}) };

    if (next) day[habitId] = next;
    else delete day[habitId];

    if (Object.keys(day).length) state.days[key] = day;
    else delete state.days[key];

    persistState();
    const changed = { key, habitId, status: next };
    renderAll(changed);

    if (next === "done") {
      const summary = daySummary(key);
      const habit = HABITS.find((item) => item.id === habitId);
      showToast(`${habit.title}已完成，第 ${summary.done} 颗星亮了`);
    }
  }

  function switchView(viewName, { scroll = true } = {}) {
    if (!["today", "calendar", "footprints"].includes(viewName)) return;
    activeView = viewName;

    for (const view of dom.views) {
      const isActive = view.dataset.view === viewName;
      view.hidden = !isActive;
      view.classList.toggle("is-active", isActive);
      view.classList.remove("is-entering");
      if (isActive) {
        void view.offsetWidth;
        view.classList.add("is-entering");
      }
    }

    for (const item of dom.navItems) {
      const isActive = item.dataset.target === viewName;
      item.classList.toggle("is-active", isActive);
      if (isActive) item.setAttribute("aria-current", "page");
      else item.removeAttribute("aria-current");
    }

    renderCurrentView();
    if (scroll) window.scrollTo({ top: 0, behavior: "auto" });
  }

  function shiftCalendarMonth(amount) {
    const next = new Date(calendarCursor.getFullYear(), calendarCursor.getMonth() + amount, 1, 12);
    const current = firstOfMonth(new Date());
    if (next > current) return;
    calendarCursor = next;

    if (next.getFullYear() === current.getFullYear() && next.getMonth() === current.getMonth()) {
      selectedDate = currentTodayKey();
    } else {
      selectedDate = dateKey(next);
    }
    renderCalendar();
  }

  function showToast(message) {
    window.clearTimeout(toastTimer);
    dom.toast.textContent = message;
    dom.toast.classList.add("is-visible");
    toastTimer = window.setTimeout(() => dom.toast.classList.remove("is-visible"), 2400);
  }

  function openSettings() {
    if (typeof dom.settingsDialog.showModal === "function") {
      if (!dom.settingsDialog.open) dom.settingsDialog.showModal();
    } else {
      dom.settingsDialog.setAttribute("open", "");
    }
  }

  function closeSettings() {
    if (typeof dom.settingsDialog.close === "function") dom.settingsDialog.close();
    else dom.settingsDialog.removeAttribute("open");
  }

  function exportBackup() {
    const payload = {
      app: "日刻",
      version: 1,
      exportedAt: new Date().toISOString(),
      days: state.days
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `日刻-备份-${currentTodayKey()}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    showToast("备份已导出，请把文件保存在安全的位置");
  }

  async function importBackup(file) {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const nextState = normalizeState(parsed);
      if (!nextState) {
        showToast("这个文件不是有效的日刻备份");
        return;
      }
      const hasCurrentData = Object.keys(state.days).length > 0;
      if (hasCurrentData && !window.confirm("导入后将用备份替换当前全部记录，是否继续？")) return;

      state = nextState;
      selectedDate = currentTodayKey();
      calendarCursor = firstOfMonth(new Date());
      persistState();
      renderAll();
      showToast(`已恢复 ${Object.keys(state.days).length} 天的记录`);
    } catch (error) {
      console.warn("日刻：导入失败。", error);
      showToast("导入失败，请确认选择的是日刻导出的 JSON 备份");
    }
  }

  function resetAllData() {
    if (Object.keys(state.days).length === 0) {
      showToast("还没有需要清空的打卡记录");
      return;
    }
    if (!window.confirm("确定清空全部打卡记录吗？此操作无法撤销，建议先导出备份。")) return;
    state = emptyState();
    selectedDate = currentTodayKey();
    calendarCursor = firstOfMonth(new Date());
    persistState();
    renderAll();
    showToast("全部打卡记录已清空");
  }

  function handleDateChange() {
    const nextToday = currentTodayKey();
    if (nextToday === knownToday) return;
    const previousToday = knownToday;
    knownToday = nextToday;
    if (selectedDate === previousToday) selectedDate = nextToday;
    calendarCursor = firstOfMonth(new Date());
    renderAll();
  }

  document.querySelector("#appMain").addEventListener("click", (event) => {
    const stateButton = event.target.closest("[data-state-action]");
    if (stateButton) {
      setStatus(stateButton.dataset.date, stateButton.dataset.habit, stateButton.dataset.stateAction);
      return;
    }

    const dayButton = event.target.closest("[data-calendar-date]");
    if (dayButton && !dayButton.disabled) {
      const changedDay = selectedDate !== dayButton.dataset.calendarDate;
      selectedDate = dayButton.dataset.calendarDate;
      renderCalendar();
      if (changedDay) {
        const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        document.querySelector(".day-detail").scrollIntoView({
          behavior: reduceMotion ? "auto" : "smooth",
          block: "start"
        });
      }
    }
  });

  for (const item of dom.navItems) {
    item.addEventListener("click", () => switchView(item.dataset.target));
  }

  dom.prevMonth.addEventListener("click", () => shiftCalendarMonth(-1));
  dom.nextMonth.addEventListener("click", () => shiftCalendarMonth(1));
  dom.settingsButton.addEventListener("click", openSettings);
  dom.openBackupButton.addEventListener("click", openSettings);
  dom.closeSettingsButton.addEventListener("click", closeSettings);
  dom.settingsDialog.addEventListener("click", (event) => {
    if (event.target === dom.settingsDialog) closeSettings();
  });

  dom.exportButton.addEventListener("click", exportBackup);
  dom.importButton.addEventListener("click", () => dom.importFile.click());
  dom.importFile.addEventListener("change", () => {
    const [file] = dom.importFile.files;
    if (file) importBackup(file);
    dom.importFile.value = "";
  });
  dom.resetButton.addEventListener("click", resetAllData);

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    dom.installButton.hidden = false;
  });

  dom.installButton.addEventListener("click", async () => {
    if (!deferredInstallPrompt) {
      dom.installButton.hidden = true;
      return;
    }
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    dom.installButton.hidden = true;
  });

  window.addEventListener("appinstalled", () => {
    deferredInstallPrompt = null;
    dom.installButton.hidden = true;
    showToast("日刻已安装到主屏幕");
  });

  window.addEventListener("storage", (event) => {
    if (event.key !== STORAGE_KEY) return;
    state = loadState();
    renderAll();
  });

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) handleDateChange();
  });
  window.addEventListener("focus", handleDateChange);
  window.setInterval(handleDateChange, 60000);

  // Expose a tiny read-only test surface for local QA; it cannot bypass the UI for state changes.
  window.__RIKE_DEBUG__ = {
    snapshot: () => JSON.parse(JSON.stringify(state)),
    today: currentTodayKey,
    activeView: () => activeView
  };

  renderAll();

  if ("serviceWorker" in navigator && /^https?:$/.test(window.location.protocol)) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch((error) => {
        console.warn("日刻：离线缓存注册失败。", error);
      });
    });
  }
})();

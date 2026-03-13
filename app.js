const STORAGE_KEY = "todo-app-items";
const MAX_BARS_PER_DAY = 3;

const state = {
  todos: loadTodos(),
  filter: "all",
  calendarMonth: getMonthStart(today()),
  expandedCalendarBar: null,
};

const elements = {
  form: document.querySelector("#todo-form"),
  input: document.querySelector("#todo-input"),
  list: document.querySelector("#todo-list"),
  emptyState: document.querySelector("#empty-state"),
  filters: document.querySelector("#filters"),
  count: document.querySelector("#todo-count"),
  monthLabel: document.querySelector("#calendar-month-label"),
  prevMonthButton: document.querySelector("#calendar-prev"),
  nextMonthButton: document.querySelector("#calendar-next"),
  calendarGrid: document.querySelector("#calendar-grid"),
  calendarEmpty: document.querySelector("#calendar-empty"),
};

elements.form.addEventListener("submit", handleSubmit);
elements.list.addEventListener("change", handleListChange);
elements.list.addEventListener("click", handleListClick);
elements.filters.addEventListener("click", handleFilterClick);
elements.prevMonthButton.addEventListener("click", () => changeCalendarMonth(-1));
elements.nextMonthButton.addEventListener("click", () => changeCalendarMonth(1));
elements.calendarGrid.addEventListener("click", handleCalendarGridClick);
elements.calendarGrid.addEventListener("keydown", handleCalendarGridKeydown);

if (typeof document.addEventListener === "function") {
  document.addEventListener("click", handleDocumentClick);
}

render();

function handleSubmit(event) {
  event.preventDefault();

  const text = elements.input.value.trim();
  if (!text) {
    return;
  }

  state.todos.unshift({
    id: crypto.randomUUID(),
    text,
    completed: false,
    createdAt: toDateKey(today()),
    completedAt: null,
  });

  elements.form.reset();
  persistTodos();
  render();
  elements.input.focus();
}

function handleListChange(event) {
  if (!event.target.matches(".todo-toggle")) {
    return;
  }

  const todo = findTodo(event.target.dataset.id);
  if (!todo) {
    return;
  }

  todo.completed = event.target.checked;
  todo.completedAt = todo.completed ? toDateKey(today()) : null;
  persistTodos();
  render();
}

function handleListClick(event) {
  if (!event.target.matches(".delete-button")) {
    return;
  }

  state.todos = state.todos.filter((todo) => todo.id !== event.target.dataset.id);
  persistTodos();
  render();
}

function handleFilterClick(event) {
  if (!event.target.matches("button[data-filter]")) {
    return;
  }

  state.filter = event.target.dataset.filter;
  render();
}

function handleCalendarGridClick(event) {
  const bar = findCalendarBarElement(event.target);
  if (!bar) {
    if (state.expandedCalendarBar !== null) {
      state.expandedCalendarBar = null;
      renderCalendar();
    }
    return;
  }

  toggleCalendarBar(bar.dataset.barKey);
}

function handleCalendarGridKeydown(event) {
  const bar = findCalendarBarElement(event.target);
  if (!bar) {
    return;
  }

  if (event.key !== "Enter" && event.key !== " ") {
    return;
  }

  event.preventDefault();
  toggleCalendarBar(bar.dataset.barKey);
}

function handleDocumentClick(event) {
  if (findCalendarBarElement(event.target)) {
    return;
  }

  if (state.expandedCalendarBar !== null) {
    state.expandedCalendarBar = null;
    renderCalendar();
  }
}

function toggleCalendarBar(barKey) {
  state.expandedCalendarBar = state.expandedCalendarBar === barKey ? null : barKey;
  renderCalendar();
}

function findCalendarBarElement(node) {
  if (!node || typeof node !== "object") {
    return null;
  }

  if (typeof node.closest === "function") {
    return node.closest("[data-bar-key]");
  }

  let current = node;
  while (current) {
    if (current.dataset && current.dataset.barKey) {
      return current;
    }
    current = current.parentNode;
  }

  return null;
}

function changeCalendarMonth(offset) {
  const month = parseDateKey(state.calendarMonth);
  month.setMonth(month.getMonth() + offset);
  state.calendarMonth = getMonthStart(month);
  state.expandedCalendarBar = null;
  renderCalendar();
}

function findTodo(id) {
  return state.todos.find((todo) => todo.id === id);
}

function getFilteredTodos() {
  switch (state.filter) {
    case "active":
      return state.todos.filter((todo) => !todo.completed);
    case "completed":
      return state.todos.filter((todo) => todo.completed);
    default:
      return state.todos;
  }
}

function render() {
  renderList();
  renderCalendar();
}

function renderList() {
  const filteredTodos = getFilteredTodos();
  const activeCount = state.todos.filter((todo) => !todo.completed).length;

  elements.list.innerHTML = filteredTodos
    .map(
      (todo) => `
        <li class="todo-item${todo.completed ? " is-completed" : ""}">
          <input
            class="todo-toggle"
            type="checkbox"
            data-id="${escapeHtml(todo.id)}"
            ${todo.completed ? "checked" : ""}
            aria-label="TODOを完了にする"
          >
          <div class="todo-body">
            <span class="todo-text">${escapeHtml(todo.text)}</span>
            <dl class="todo-meta">
              <div>
                <dt>登録日</dt>
                <dd>${formatDisplayDate(todo.createdAt)}</dd>
              </div>
              <div>
                <dt>完了日</dt>
                <dd>${todo.completedAt ? formatDisplayDate(todo.completedAt) : "未完了"}</dd>
              </div>
            </dl>
          </div>
          <button class="delete-button" type="button" data-id="${escapeHtml(todo.id)}">削除</button>
        </li>
      `
    )
    .join("");

  elements.emptyState.hidden = filteredTodos.length > 0;
  elements.count.textContent = `未完了 ${activeCount} 件 / 全体 ${state.todos.length} 件`;

  Array.from(elements.filters.querySelectorAll("button")).forEach((button) => {
    button.classList.toggle("is-active", button.dataset.filter === state.filter);
  });
}

function renderCalendar() {
  const monthStart = parseDateKey(state.calendarMonth);
  const barsByDate = buildCalendarBarsForMonth(monthStart);

  elements.monthLabel.textContent = formatMonthLabel(state.calendarMonth);
  elements.calendarGrid.innerHTML = buildCalendarCells(monthStart, barsByDate);
  elements.calendarEmpty.hidden = barsByDate.size > 0;
}

function buildCalendarBarsForMonth(monthStart) {
  const monthEnd = getMonthEnd(monthStart);
  const barsByDate = new Map();

  state.todos.forEach((todo) => {
    const rangeStart = parseDateKey(todo.createdAt);
    const rangeEnd = parseDateKey(todo.completedAt || todo.createdAt);

    if (rangeEnd < monthStart || rangeStart > monthEnd) {
      return;
    }

    const visibleStart = maxDate(rangeStart, monthStart);
    const visibleEnd = minDate(rangeEnd, monthEnd);

    for (
      let cursor = new Date(visibleStart);
      cursor <= visibleEnd;
      cursor.setDate(cursor.getDate() + 1)
    ) {
      const dateKey = toDateKey(cursor);
      const currentBars = barsByDate.get(dateKey) ?? [];
      currentBars.push({
        key: `${todo.id}:${dateKey}`,
        text: todo.text,
        createdAt: todo.createdAt,
        completedAt: todo.completedAt,
        isStart: dateKey === todo.createdAt,
        isEnd: todo.completedAt ? dateKey === todo.completedAt : true,
        isSingleDay: !todo.completedAt || todo.createdAt === todo.completedAt,
      });
      barsByDate.set(dateKey, currentBars);
    }
  });

  return barsByDate;
}

function buildCalendarCells(monthStart, barsByDate) {
  const startDay = new Date(monthStart);
  startDay.setDate(1 - monthStart.getDay());

  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(startDay);
    date.setDate(startDay.getDate() + index);

    const dateKey = toDateKey(date);
    const allBars = barsByDate.get(dateKey) ?? [];
    const visibleBars = allBars.slice(0, MAX_BARS_PER_DAY);
    const hiddenCount = Math.max(0, allBars.length - visibleBars.length);
    const isOutsideMonth = date.getMonth() !== monthStart.getMonth();

    return `
      <section class="calendar-day${isOutsideMonth ? " is-outside" : ""}">
        <header>
          <time datetime="${dateKey}">${date.getDate()}</time>
        </header>
        <ul class="calendar-bars">
          ${visibleBars.map((bar) => buildCalendarBar(bar)).join("")}
          ${hiddenCount > 0 ? `<li class="calendar-bars-more">+${hiddenCount}</li>` : ""}
        </ul>
      </section>
    `;
  }).join("");
}

function buildCalendarBar(bar) {
  const isExpanded = state.expandedCalendarBar === bar.key;

  return `
    <li
      class="calendar-bar${bar.isStart ? " is-start" : ""}${bar.isEnd ? " is-end" : ""}${bar.isSingleDay ? " is-single" : ""}${isExpanded ? " is-expanded" : ""}"
      data-bar-key="${escapeHtml(bar.key)}"
      tabindex="0"
      role="button"
      aria-expanded="${isExpanded ? "true" : "false"}"
      aria-label="${escapeHtml(getCalendarBarLabel(bar))}"
      title="${escapeHtml(getCalendarBarLabel(bar))}"
    >
      <span class="calendar-bar-text">${escapeHtml(bar.text)}</span>
      <span class="calendar-bar-popover" aria-hidden="${isExpanded ? "false" : "true"}">
        <span class="calendar-bar-popover-title">${escapeHtml(bar.text)}</span>
        <span class="calendar-bar-popover-dates">
          ${escapeHtml(formatCalendarRange(bar.createdAt, bar.completedAt))}
        </span>
      </span>
    </li>
  `;
}

function getCalendarBarLabel(bar) {
  return `${bar.text} (${formatCalendarRange(bar.createdAt, bar.completedAt)})`;
}

function formatCalendarRange(createdAt, completedAt) {
  if (!completedAt) {
    return `${formatDisplayDate(createdAt)} 登録`;
  }
  return `${formatDisplayDate(createdAt)} - ${formatDisplayDate(completedAt)}`;
}

function loadTodos() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return [];
    }

    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter(isValidTodo).map(normalizeTodo)
      : [];
  } catch (error) {
    console.warn("localStorage から TODO を復元できませんでした", error);
    return [];
  }
}

function persistTodos() {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state.todos));
  } catch (error) {
    console.warn("localStorage に TODO を保存できませんでした", error);
  }
}

function isValidTodo(todo) {
  return todo && typeof todo === "object" && "id" in todo && "text" in todo && "completed" in todo;
}

function normalizeTodo(todo) {
  return {
    id: String(todo.id),
    text: String(todo.text),
    completed: Boolean(todo.completed),
    createdAt: isDateKey(todo.createdAt) ? todo.createdAt : toDateKey(today()),
    completedAt: isDateKey(todo.completedAt) ? todo.completedAt : null,
  };
}

function today() {
  return new Date();
}

function toDateKey(value) {
  const date = new Date(value);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function parseDateKey(value) {
  return new Date(`${value}T00:00:00`);
}

function isDateKey(value) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function getMonthStart(value) {
  const date = new Date(value);
  date.setDate(1);
  return toDateKey(date);
}

function getMonthEnd(value) {
  const date = new Date(value);
  date.setMonth(date.getMonth() + 1, 0);
  return new Date(date);
}

function minDate(left, right) {
  return left <= right ? new Date(left) : new Date(right);
}

function maxDate(left, right) {
  return left >= right ? new Date(left) : new Date(right);
}

function formatDisplayDate(dateKey) {
  const date = parseDateKey(dateKey);
  return `${date.getFullYear()}/${date.getMonth() + 1}/${date.getDate()}`;
}

function formatMonthLabel(dateKey) {
  const date = parseDateKey(dateKey);
  return `${date.getFullYear()}年${date.getMonth() + 1}月`;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

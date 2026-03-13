const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function createElement(name) {
  return {
    name,
    value: "",
    innerHTML: "",
    hidden: false,
    textContent: "",
    dataset: {},
    listeners: {},
    focusCalled: false,
    addEventListener(type, handler) {
      this.listeners[type] = handler;
    },
    reset() {},
    focus() {
      this.focusCalled = true;
    },
    querySelectorAll() {
      return [];
    },
  };
}

function createHarness({ storedValue = null, now = "2026-03-14T09:00:00" } = {}) {
  const form = createElement("form");
  const input = createElement("input");
  const list = createElement("list");
  const emptyState = createElement("emptyState");
  const filters = createElement("filters");
  const count = createElement("count");
  const monthLabel = createElement("monthLabel");
  const prevMonthButton = createElement("prevMonthButton");
  const nextMonthButton = createElement("nextMonthButton");
  const calendarGrid = createElement("calendarGrid");
  const calendarEmpty = createElement("calendarEmpty");

  const filterButtons = [
    { dataset: { filter: "all" }, classList: createClassList() },
    { dataset: { filter: "active" }, classList: createClassList() },
    { dataset: { filter: "completed" }, classList: createClassList() },
  ];
  filters.querySelectorAll = () => filterButtons;
  form.reset = () => {
    input.value = "";
  };

  const storage = new Map();
  if (storedValue !== null) {
    storage.set("todo-app-items", storedValue);
  }

  const localStorage = {
    getItem(key) {
      return storage.has(key) ? storage.get(key) : null;
    },
    setItem(key, value) {
      storage.set(key, value);
    },
  };

  const document = {
    querySelector(selector) {
      switch (selector) {
        case "#todo-form":
          return form;
        case "#todo-input":
          return input;
        case "#todo-list":
          return list;
        case "#empty-state":
          return emptyState;
        case "#filters":
          return filters;
        case "#todo-count":
          return count;
        case "#calendar-month-label":
          return monthLabel;
        case "#calendar-prev":
          return prevMonthButton;
        case "#calendar-next":
          return nextMonthButton;
        case "#calendar-grid":
          return calendarGrid;
        case "#calendar-empty":
          return calendarEmpty;
        default:
          throw new Error(`Unknown selector: ${selector}`);
      }
    },
    addEventListener() {},
  };

  const fixedNow = new Date(now);
  const RealDate = Date;
  function FakeDate(...args) {
    if (args.length === 0) {
      return new RealDate(fixedNow);
    }
    return new RealDate(...args);
  }
  FakeDate.now = () => fixedNow.getTime();
  FakeDate.parse = RealDate.parse;
  FakeDate.UTC = RealDate.UTC;
  FakeDate.prototype = RealDate.prototype;

  const context = {
    window: { localStorage },
    document,
    crypto: { randomUUID: () => "generated-id" },
    console,
    Date: FakeDate,
  };
  context.globalThis = context;

  const source = fs.readFileSync(path.join(__dirname, "app.js"), "utf8");
  const instrumented = `${source}
globalThis.__appExports = {
  state,
  handleSubmit,
  handleListChange,
  handleListClick,
  handleFilterClick,
  changeCalendarMonth
};`;

  vm.runInNewContext(instrumented, context, { filename: "app.js" });

  return {
    ...context.__appExports,
    storage,
    input,
    list,
    emptyState,
    count,
    filterButtons,
    monthLabel,
    calendarGrid,
    calendarEmpty,
  };
}

function createClassList() {
  return {
    values: new Set(),
    toggle(name, force) {
      if (force) {
        this.values.add(name);
      } else {
        this.values.delete(name);
      }
    },
    contains(name) {
      return this.values.has(name);
    },
  };
}

function toPlain(value) {
  return JSON.parse(JSON.stringify(value));
}

const tests = [];

function test(name, fn) {
  tests.push({ name, fn });
}

test("load normalizes stored todo fields", () => {
  const app = createHarness({
    storedValue: JSON.stringify([
      { id: 1, text: "task", completed: 0, createdAt: "2026-03-01", completedAt: "2026-03-02" },
      { nope: true },
    ]),
  });

  assert.deepEqual(toPlain(app.state.todos), [
    {
      id: "1",
      text: "task",
      completed: false,
      createdAt: "2026-03-01",
      completedAt: "2026-03-02",
    },
  ]);
});

test("submit stores createdAt automatically", () => {
  const app = createHarness();
  app.input.value = "  買い物をする ";

  app.handleSubmit({ preventDefault() {} });

  assert.deepEqual(toPlain(app.state.todos[0]), {
    id: "generated-id",
    text: "買い物をする",
    completed: false,
    createdAt: "2026-03-14",
    completedAt: null,
  });
  assert.equal(app.count.textContent, "未完了 1 件 / 全体 1 件");
  assert.match(app.list.innerHTML, /登録日/);
});

test("blank input is ignored", () => {
  const app = createHarness();
  app.input.value = "   ";

  app.handleSubmit({ preventDefault() {} });

  assert.equal(app.state.todos.length, 0);
});

test("complete toggle updates completedAt", () => {
  const app = createHarness({
    storedValue: JSON.stringify([
      { id: "a", text: "task", completed: false, createdAt: "2026-03-10", completedAt: null },
    ]),
    now: "2026-03-15T08:00:00",
  });

  app.handleListChange({
    target: {
      matches: (selector) => selector === ".todo-toggle",
      dataset: { id: "a" },
      checked: true,
    },
  });

  assert.equal(app.state.todos[0].completedAt, "2026-03-15");
  assert.equal(app.count.textContent, "未完了 0 件 / 全体 1 件");

  app.handleListChange({
    target: {
      matches: (selector) => selector === ".todo-toggle",
      dataset: { id: "a" },
      checked: false,
    },
  });

  assert.equal(app.state.todos[0].completedAt, null);
  assert.match(app.list.innerHTML, /未完了/);
});

test("filter switches visible items", () => {
  const app = createHarness({
    storedValue: JSON.stringify([
      { id: "a", text: "active", completed: false, createdAt: "2026-03-10", completedAt: null },
      { id: "b", text: "done", completed: true, createdAt: "2026-03-11", completedAt: "2026-03-12" },
    ]),
  });

  app.handleFilterClick({
    target: {
      matches: (selector) => selector === "button[data-filter]",
      dataset: { filter: "completed" },
    },
  });

  assert.equal(app.state.filter, "completed");
  assert.match(app.list.innerHTML, /done/);
  assert.doesNotMatch(app.list.innerHTML, /active/);
  assert.equal(app.filterButtons[2].classList.contains("is-active"), true);
});

test("delete removes the targeted todo", () => {
  const app = createHarness({
    storedValue: JSON.stringify([
      { id: "a", text: "first", completed: false, createdAt: "2026-03-10", completedAt: null },
      { id: "b", text: "second", completed: true, createdAt: "2026-03-11", completedAt: "2026-03-12" },
    ]),
  });

  app.handleListClick({
    target: {
      matches: (selector) => selector === ".delete-button",
      dataset: { id: "a" },
    },
  });

  assert.deepEqual(toPlain(app.state.todos), [
    { id: "b", text: "second", completed: true, createdAt: "2026-03-11", completedAt: "2026-03-12" },
  ]);
});

test("calendar renders range bars instead of text labels", () => {
  const app = createHarness({
    storedValue: JSON.stringify([
      { id: "a", text: "企画を書く", completed: true, createdAt: "2026-03-14", completedAt: "2026-03-15" },
    ]),
  });

  assert.equal(app.monthLabel.textContent, "2026年3月");
  assert.match(app.calendarGrid.innerHTML, /calendar-bar/);
  assert.match(app.calendarGrid.innerHTML, /企画を書く/);
  assert.doesNotMatch(app.calendarGrid.innerHTML, />登録</);
  assert.doesNotMatch(app.calendarGrid.innerHTML, />完了</);
  assert.equal(app.calendarEmpty.hidden, true);
});

test("calendar month navigation updates visible month", () => {
  const app = createHarness({
    storedValue: JSON.stringify([
      { id: "a", text: "4月の予定", completed: false, createdAt: "2026-04-01", completedAt: null },
    ]),
  });

  app.changeCalendarMonth(1);

  assert.equal(app.monthLabel.textContent, "2026年4月");
  assert.match(app.calendarGrid.innerHTML, /4月の予定/);

  app.changeCalendarMonth(1);

  assert.equal(app.monthLabel.textContent, "2026年5月");
  assert.equal(app.calendarEmpty.hidden, false);
});

let passed = 0;

for (const { name, fn } of tests) {
  try {
    fn();
    passed += 1;
    console.log(`PASS ${name}`);
  } catch (error) {
    console.error(`FAIL ${name}`);
    console.error(error.stack);
    process.exitCode = 1;
  }
}

if (process.exitCode) {
  console.error(`${passed}/${tests.length} tests passed`);
} else {
  console.log(`${passed}/${tests.length} tests passed`);
}

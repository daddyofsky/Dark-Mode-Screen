const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const {join} = require("node:path");
const {test} = require("node:test");
const vm = require("node:vm");

const background = readFileSync(join(__dirname, "../Firefox/main.js"), "utf8");
const overnight = {enabled: true, start: "18:00", end: "07:30"};
const daytime = {enabled: true, start: "09:00", end: "17:30"};

function backgroundAt(time, settings, icons = []) {
  const [hour, minute] = time.split(":").map(Number);
  const event = {addListener() {}};
  const context = vm.createContext({
    Date: class extends Date {
      constructor() {
        super(2026, 0, 1, hour, minute);
      }
    },
    document: {addEventListener() {}},
    browser: {
      storage: {sync: {get: async () => settings}, onChanged: event},
      webNavigation: {onDOMContentLoaded: event},
      tabs: {onUpdated: event, query: async () => []},
      browserAction: {
        onClicked: event,
        setIcon: async ({path}) => icons.push(path),
        setTitle: async () => {}
      },
      alarms: {onAlarm: event},
      commands: {onCommand: event},
      runtime: {onInstalled: event}
    }
  });
  vm.runInContext(background, context);
  return context;
}

function isActiveAt(time, settings) {
  return vm.runInContext("settingsReady.then(() => isDarkModeActive())", backgroundAt(time, settings));
}

test("overnight schedule includes the start and excludes the next morning's end", async () => {
  const settings = {darkmode: true, schedule: overnight};
  for (const [time, expected] of [
    ["17:59", false], ["18:00", true], ["23:59", true], ["00:00", true],
    ["07:29", true], ["07:30", false]
  ]) {
    assert.equal(await isActiveAt(time, settings), expected, time);
  }
});

test("daytime schedule only applies between start and end on the same day", async () => {
  const settings = {darkmode: true, schedule: daytime};
  for (const [time, expected] of [
    ["08:59", false], ["09:00", true], ["17:29", true], ["17:30", false]
  ]) {
    assert.equal(await isActiveAt(time, settings), expected, time);
  }
});

test("the toolbar can pause the schedule during its active hours", async () => {
  assert.equal(await isActiveAt("22:00", {darkmode: false, schedule: overnight}), false);
});

test("missing, disabled and invalid schedules leave the toolbar in manual mode", async () => {
  for (const schedule of [
    undefined, {...overnight, enabled: false}, {...overnight, end: "18:00"}, {...overnight, start: "24:00"}
  ]) {
    assert.equal(await isActiveAt("12:00", {darkmode: true, schedule}), true);
    assert.equal(await isActiveAt("12:00", {darkmode: false, schedule}), false);
  }
});

test("a running schedule shows the clock on both toolbar icons", async () => {
  for (const [time, expected] of [["22:00", "moon-schedule.svg"], ["12:00", "sun-schedule.svg"]]) {
    const icons = [];
    const context = backgroundAt(time, {darkmode: true, schedule: overnight}, icons);
    await vm.runInContext("settingsReady.then(() => refreshDarkMode(true))", context);
    assert.deepEqual(icons, [expected], time);
  }
});

test("pausing and resuming the schedule updates the clock outside scheduled hours", async () => {
  const icons = [];
  const context = backgroundAt("12:00", {darkmode: true, schedule: overnight}, icons);
  await vm.runInContext("settingsReady.then(() => refreshDarkMode(true))", context);
  await vm.runInContext('storageUpdated({darkmode: {newValue: false}}, "sync")', context);
  await vm.runInContext('storageUpdated({darkmode: {newValue: true}}, "sync")', context);
  assert.deepEqual(icons, ["sun-schedule.svg", "sun.svg", "sun-schedule.svg"]);
});

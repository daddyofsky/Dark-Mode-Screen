let darkmode = false;
let relax = 0;
let excludedSites = [];
let color = [36, 34, 33, 40];
let schedule;
let appliedDarkMode;
async function updateVariables() {
  let settings = await browser.storage.sync.get(["darkmode", "exclude", "color", "schedule"]);
  darkmode = settings.darkmode === true;
  excludedSites = settings.exclude || [];
  color = settings.color || [36, 34, 33, 40];
  schedule = settings.schedule;
}
function checkSites(tab) {
  return !excludedSites.includes(new URL(tab.url).hostname);
}
function hasSchedule() {
  const time = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
  return schedule?.enabled === true && time.test(schedule.start) && time.test(schedule.end) && schedule.start !== schedule.end;
}
function isDarkModeActive() {
  if (!darkmode || !hasSchedule())
    return darkmode;

  const now = new Date();
  const time = [now.getHours(), now.getMinutes()].map(value => String(value).padStart(2, "0")).join(":");
  if (schedule.start < schedule.end)
    return schedule.start <= time && time < schedule.end;

  return time >= schedule.start || time < schedule.end;
}
function toggleDarkMode(tab, active = isDarkModeActive()) {
  if (!tab.url || tab.discarded)
    return;

  const show = active && checkSites(tab);
  return browser.tabs.executeScript(tab.id, {code: `(() => {
  let darkModeScreen = document.getElementById("dark-mode-screen-extension");
  if (!${show}) {
    darkModeScreen?.remove();
    return;
  }
  if (!darkModeScreen) {
    darkModeScreen = document.createElement("div");
    darkModeScreen.id = "dark-mode-screen-extension";
    darkModeScreen.style.cssText = "width: 100%; height: 100%; position: fixed; top: 0px; left: 0px; z-index: 2147483647; pointer-events: none; mix-blend-mode: multiply;";
    document.body.append(darkModeScreen);
  }
  darkModeScreen.style.backgroundColor = "rgba(${color[0]}, ${color[1]}, ${color[2]}, ${color[3] / 100})";
})();`}).catch(() => {
    // Firefox blocks injection on restricted pages, and a tab may close before injection.
  });
}
async function refreshDarkMode(force = false) {
  if (!force && appliedDarkMode === isDarkModeActive())
    return;

  const tabs = await browser.tabs.query({});
  const active = isDarkModeActive();
  appliedDarkMode = active;
  const scheduled = hasSchedule();
  const icon = `${active ? "moon" : "sun"}${scheduled && darkmode ? "-schedule" : ""}.svg`;
  const toggleTitle = scheduled ? (darkmode ? "Pause dark mode schedule" : "Resume dark mode schedule") : "Toggle dark mode";
  await Promise.all([
    browser.browserAction.setIcon({path: icon}),
    browser.browserAction.setTitle({title: toggleTitle + " or middle click to open settings"}),
    ...tabs.map(tab => toggleDarkMode(tab, active))
  ]);
}
function updateScheduleAlarm() {
  if (hasSchedule()) {
    const nextMinute = (Math.floor(Date.now() / 60000) + 1) * 60000;
    browser.alarms.create("darkModeSchedule", {when: nextMinute, periodInMinutes: 1});
  } else {
    return browser.alarms.clear("darkModeSchedule");
  }
}
function openPopup() {
  browser.browserAction.setPopup({popup: "popup.html"});
  browser.browserAction.openPopup();
  browser.browserAction.setPopup({popup: null});
}
async function toolbarDark(tab, click) {
  if (!relax) {
    relax = 1;
    try {
      if (click.button === 0) {
        await settingsReady;
        await browser.storage.sync.set({darkmode: !darkmode});
      } else if (click.button === 1)
        openPopup();
    } finally {
      setTimeout(() => relax = 0, 200);
    }
  }
}
async function newTabDark(details) {
  if (details.frameId === 0) {
    await settingsReady;
    const tab = await browser.tabs.get(details.tabId).catch(() => null);
    if (tab)
      await toggleDarkMode(tab);
  }
}
async function tabUpdated(t, c, tab) {
  if (c.status === "complete") {
    await settingsReady;
    await toggleDarkMode(tab);
  }
}
async function storageUpdated(changes, area) {
  if (area !== "sync" || !(changes.darkmode || changes.schedule || changes.color || changes.exclude))
    return;

  await settingsReady;
  if (changes.darkmode)
    darkmode = changes.darkmode.newValue === true;
  if (changes.color)
    color = changes.color.newValue || [36, 34, 33, 40];
  if (changes.exclude)
    excludedSites = changes.exclude.newValue || [];
  if (changes.schedule) {
    schedule = changes.schedule.newValue;
    await updateScheduleAlarm();
  }
  await refreshDarkMode(true);
}
const settingsReady = updateVariables();
browser.webNavigation.onDOMContentLoaded.addListener(newTabDark);
browser.tabs.onUpdated.addListener(tabUpdated);
browser.browserAction.onClicked.addListener(toolbarDark);
browser.storage.onChanged.addListener(storageUpdated);
browser.alarms.onAlarm.addListener(async alarm => {
  if (alarm.name === "darkModeSchedule") {
    await settingsReady;
    await refreshDarkMode();
  }
});
async function excludeSite() {
  await settingsReady;
  let activeTab = (await browser.tabs.query({currentWindow: true, active: true}))[0];
  if (!activeTab?.url)
    return;

  let url = new URL(activeTab.url).hostname;
  await browser.storage.sync.set({
    exclude: checkSites(activeTab) ? [...excludedSites, url] : excludedSites.filter(site => site !== url)
  });
}
browser.commands.onCommand.addListener(excludeSite);
document.addEventListener("DOMContentLoaded", async () => {
  browser.menus.create({onclick: openPopup, id: "brwsracshn", contexts: ["all"], title: "Open settings"});
  await settingsReady;
  await updateScheduleAlarm();
  await refreshDarkMode(true);
});
browser.runtime.onInstalled.addListener(async details => {
  if (details.reason === "update") {
    await settingsReady;
    const uniqueSites = [...new Set(excludedSites.filter(Boolean))];
    if (uniqueSites.length !== excludedSites.length)
      await browser.storage.sync.set({exclude: uniqueSites});
  }
});

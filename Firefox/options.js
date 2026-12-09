let redSlider = document.querySelector("#redSlider");
let greenSlider = document.querySelector("#greenSlider");
let blueSlider = document.querySelector("#blueSlider");
let alphaSlider = document.querySelector("#alphaSlider");
let redLabel = document.querySelector("#redLabel");
let greenLabel = document.querySelector("#greenLabel");
let blueLabel = document.querySelector("#blueLabel");
let alphaLabel = document.querySelector("#alphaLabel");
let resetBtn = document.querySelector("#reset");
let excludeList = document.querySelector("#excludeList");
let scheduleForm = document.querySelector("#scheduleForm");
let scheduleControls = document.querySelector("#scheduleControls");
let scheduleEnabled = document.querySelector("#scheduleEnabled");
let scheduleStart = document.querySelector("#scheduleStart");
let scheduleEnd = document.querySelector("#scheduleEnd");
let scheduleStatus = document.querySelector("#scheduleStatus");
let currClr;
function setColor(currClr) {
  return browser.storage.sync.set({color: currClr});
}
scheduleEnabled.addEventListener("change", () => {
  scheduleStart.disabled = scheduleEnd.disabled = !scheduleEnabled.checked;
  scheduleStatus.textContent = "";
});
scheduleForm.addEventListener("submit", async event => {
  event.preventDefault();
  const schedule = {
    enabled: scheduleEnabled.checked,
    start: scheduleStart.value || scheduleStart.defaultValue,
    end: scheduleEnd.value || scheduleEnd.defaultValue
  };
  if (schedule.enabled && schedule.start === schedule.end) {
    scheduleStatus.textContent = "Choose different start and end times.";
    scheduleEnd.focus();
    return;
  }

  scheduleControls.disabled = true;
  try {
    const previous = (await browser.storage.sync.get("schedule")).schedule;
    const settings = {schedule};
    if (schedule.enabled && !previous?.enabled)
      settings.darkmode = true;
    await browser.storage.sync.set(settings);
    scheduleStatus.textContent = "Schedule saved.";
  } catch {
    scheduleStatus.textContent = "Could not save the schedule. Try again.";
  } finally {
    scheduleControls.disabled = false;
  }
});
redSlider.addEventListener("input", event => {
  currClr[0] = event.target.value;
  redLabel.textContent = "Red: " + currClr[0];
  setColor(currClr);
});
greenSlider.addEventListener("input", event => {
  currClr[1] = event.target.value;
  greenLabel.textContent = "Green: " + currClr[1];
  setColor(currClr);
});
blueSlider.addEventListener("input", event => {
  currClr[2] = event.target.value;
  blueLabel.textContent = "Blue: " + currClr[2];
  setColor(currClr);
});
alphaSlider.addEventListener("input", event => {
  currClr[3] = event.target.value;
  alphaLabel.textContent = "Alpha: " + currClr[3];
  setColor(currClr);
});
document.addEventListener("DOMContentLoaded", async function() {
  try {
    const {schedule} = await browser.storage.sync.get("schedule");
    scheduleEnabled.checked = schedule?.enabled === true;
    scheduleStart.value = schedule?.start || scheduleStart.defaultValue;
    scheduleEnd.value = schedule?.end || scheduleEnd.defaultValue;
    scheduleStart.disabled = scheduleEnd.disabled = !scheduleEnabled.checked;
    scheduleControls.disabled = false;
  } catch {
    scheduleStatus.textContent = "Could not load the schedule. Reopen settings to try again.";
  }

  currClr = (await browser.storage.sync.get("color")).color || [36, 34, 33, 40];
  redLabel.textContent = "Red: " + currClr[0];
  greenLabel.textContent = "Green: " + currClr[1];
  blueLabel.textContent = "Blue: " + currClr[2];
  alphaLabel.textContent = "Alpha: " + currClr[3];
  redSlider.value = Number(currClr[0]);
  greenSlider.value = Number(currClr[1]);
  blueSlider.value = Number(currClr[2]);
  alphaSlider.value = Number(currClr[3]);
  ((await browser.storage.sync.get("exclude")).exclude || []).forEach(URL => {
    let urlElement = document.createElement("p");
    urlElement.innerText = URL;
    excludeList.append(urlElement);
  });
});
resetBtn.onclick = () => {
  currClr = [36, 34, 33, 40];
  redLabel.textContent = "Red: " + currClr[0];
  greenLabel.textContent = "Green: " + currClr[1];
  blueLabel.textContent = "Blue: " + currClr[2];
  alphaLabel.textContent = "Alpha: " + currClr[3];
  redSlider.value = currClr[0];
  greenSlider.value = currClr[1];
  blueSlider.value = currClr[2];
  alphaSlider.value = currClr[3];
  setColor(currClr);
}

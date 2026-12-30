// Google Apps Script that adds directory searches to the "search log" tab of the church spreadsheet.
// It runs inside the spreadsheet (Extensions > Apps Script), not in this repo. After changing it here,
// paste it there, then Deploy > Manage deployments > Edit > New version, which keeps the same address.
// Anyone can post to its address, so it can only add rows to that one tab and never returns sheet data.

/** @OnlyCurrentDoc */

const TAB = "search log";
const PER_DAY = 2000; // stops a flood from filling the sheet
const SOURCES = ["home page", "directory", "link"];

function doPost(e) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return reply("busy");
  try {
    const data = JSON.parse(e.postData.contents);
    const find = clean(data.find), near = clean(data.near);
    if ((!find && !near) || isPrivate(find) || isPrivate(near)) return reply("skipped");
    const results = Math.min(Math.max(Math.floor(Number(data.results)) || 0, 0), 9999);
    const from = SOURCES.includes(data.from) ? data.from : "";

    const props = PropertiesService.getScriptProperties();
    const today = new Date().toISOString().slice(0, 10);
    const [day, used] = (props.getProperty("count") || "").split(" ");
    const count = day === today ? Number(used) : 0;
    if (count >= PER_DAY) return reply("full");
    props.setProperty("count", `${today} ${count + 1}`);

    const sheet = SpreadsheetApp.getActive().getSheetByName(TAB);
    const row = sheet.getLastRow() + 1;
    if (row > sheet.getMaxRows()) sheet.insertRowsAfter(sheet.getMaxRows(), 500);
    sheet.getRange(row, 1, 1, 5)
      .setNumberFormats([["yyyy-mm-dd h:mm am/pm", "@", "@", "0", "@"]])
      .setValues([[new Date(), find, near, results, from]]);
    return reply("ok");
  } catch (err) {
    return reply("error");
  } finally {
    lock.releaseLock();
  }
}

// Opening the address in a browser shows this, to check that it is deployed
function doGet() {
  return reply("Search log is running.");
}

const reply = (text) => ContentService.createTextOutput(text);

// Leading = + - @ ' would make a cell a formula
const clean = (value) =>
  String(value == null ? "" : value).replace(/\s+/g, " ").slice(0, 100).replace(/^[\s=+\-@']+/, "").trim();

// Email addresses and phone numbers are not kept. ZIP codes are.
const isPrivate = (text) => /\S@\S/.test(text) || text.replace(/\D/g, "").length >= 7;

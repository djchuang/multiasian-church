// Google Apps Script for the church spreadsheet. It adds directory searches to the "search log" tab and
// churches sent from /add/ to the "church-data" tab.
// It runs inside the spreadsheet (Extensions > Apps Script), not in this repo. After changing it here,
// paste it there, then Deploy > Manage deployments > Edit > New version, which keeps the same address.
// Anyone can post to its address, so it can only add rows to those two tabs and never returns sheet data.

/** @OnlyCurrentDoc */

const TAB = "search log";
const PER_DAY = 2000; // stops a flood from filling the sheet
const SOURCES = ["home page", "directory", "link"];
const CHURCH_TAB = "church-data";
const CHURCHES_PER_DAY = 100;
// The "public" tab leaves out rows with this in Flag, so they stay off the site until it is cleared
const REVIEW = "Needs review";

function doPost(e) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return reply("busy");
  try {
    const data = JSON.parse(e.postData.contents);
    if (data.type === "church") return reply(addChurch(data));
    const find = clean(data.find), near = clean(data.near);
    if ((!find && !near) || isPrivate(find) || isPrivate(near)) return reply("skipped");
    const results = Math.min(Math.max(Math.floor(Number(data.results)) || 0, 0), 9999);
    const from = SOURCES.includes(data.from) ? data.from : "";

    if (!underLimit("count", PER_DAY)) return reply("full");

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

// Adds one church below the last row. The time goes in Source Notes.
function addChurch(data) {
  if (data.trap) return "added"; // a hidden box that only bots fill in
  const name = clean(data.name), state = clean(data.state);
  let city = clean(data.city), url = clean(data.url, 300);
  if (!name || !city || !/^[A-Z]{2}$/.test(state)) return "missing";
  if (url && !/^https?:\/\//i.test(url)) url = "http://" + url;
  if (!/^https?:\/\/[^\s\/]+\.[^\s\/]+/i.test(url)) return "missing";
  if (!underLimit("churches", CHURCHES_PER_DAY)) return "full";

  const canada = data.country === "Canada"; // the sheet writes these as "Burnaby, BC" and "Canada*"
  if (canada) city = `${city}, ${state}`;
  const book = SpreadsheetApp.getActive();
  const sheet = book.getSheetByName(CHURCH_TAB);
  const [head, ...rows] = sheet.getDataRange().getDisplayValues();
  const col = (title) => {
    const i = head.findIndex((h) => h.trim() === title);
    if (i < 0) throw new Error(`No column named ${title}`);
    return i;
  };
  const place = canada ? "Canada*" : state;
  const same = (a, b) => a.trim().toLowerCase() === b.toLowerCase();
  const nearby = rows.filter((r) => same(r[col("City")], city) && same(r[col("State")], place));
  if (nearby.length) city = nearby[0][col("City")].trim(); // "irvine" becomes "Irvine", which area searches need
  const repeat = nearby.some((r) => same(r[col("Church Name")], name));
  const region = canada ? "Canada" : (nearby.find((r) => r[col("Region")]) || [])[col("Region")] || "";
  const year = /^\d{4}$/.test(clean(data.year)) ? clean(data.year) : "";
  const time = Utilities.formatDate(new Date(), book.getSpreadsheetTimeZone(), "yyyy-MM-dd h:mm a z");
  const note = clean(data.note, 500);

  const row = head.map(() => "");
  const set = (title, value) => { row[col(title)] = value; };
  set("Church Name", name);
  set("City", city);
  set("State", place);
  set("Website URL", url);
  set("Year Started", year);
  set("Region", region);
  set("Pastor", clean(data.pastor));
  set("Phone", clean(data.phone));
  set("Email", clean(data.email));
  set("Flag", repeat ? `${REVIEW}; Possible duplicate` : REVIEW);
  set("Source Notes", `Added from multiasian.church/add on ${time}${note ? `: ${note}` : ""}`);

  const at = sheet.getLastRow() + 1;
  if (at > sheet.getMaxRows()) sheet.insertRowsAfter(sheet.getMaxRows(), 1);
  // "@" is plain text, so nothing sent in can turn into a formula or a date
  sheet.getRange(at, 1, 1, row.length).setNumberFormats([row.map(() => "@")]).setValues([row]);
  return "added";
}

// Counts one more use today. False once the day's limit is reached.
function underLimit(key, limit) {
  const props = PropertiesService.getScriptProperties();
  const today = new Date().toISOString().slice(0, 10);
  const [day, used] = (props.getProperty(key) || "").split(" ");
  const count = day === today ? Number(used) : 0;
  if (count >= limit) return false;
  props.setProperty(key, `${today} ${count + 1}`);
  return true;
}

// Opening the address in a browser shows this, to check which version is deployed
function doGet() {
  return reply("Running: search log and new churches.");
}

const reply = (text) => ContentService.createTextOutput(text);

// Leading = + - @ ' would make a cell a formula
const clean = (value, max = 100) =>
  String(value == null ? "" : value).replace(/\s+/g, " ").slice(0, max).replace(/^[\s=+\-@']+/, "").trim();

// Email addresses and phone numbers are not kept. ZIP codes are.
const isPrivate = (text) => /\S@\S/.test(text) || text.replace(/\D/g, "").length >= 7;

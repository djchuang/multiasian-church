// Google Apps Script for the church spreadsheet. It adds directory searches to the "search log" tab and
// churches sent from /add/ to the "church-data" or "Asian-language" tab, emails a daily list of those
// churches, and emails messages sent from /contact/.
// It runs inside the spreadsheet (Extensions > Apps Script), not in this repo. After changing it here,
// paste it there, then Deploy > Manage deployments > Edit > New version, which keeps the same address.
// Run setUpDailyEmail once in the editor to start the daily list.
// Anyone can post to its address, so it can only add rows to those three tabs and email two fixed addresses.
// It never returns sheet data, and contact messages are not saved in the sheet.

/** @OnlyCurrentDoc */

const TAB = "search log";
const PER_DAY = 2000; // stops a flood from filling the sheet
const SOURCES = ["home page", "directory", "link"];
const CHURCH_TAB = "church-data"; // churches with services in English only
const ASIAN_TAB = "Asian-language"; // churches with any other language
const LANGUAGES = ["Korean", "Chinese", "Vietnamese", "Japanese", "English"]; // the boxes on /add/
const CHURCHES_PER_DAY = 100;
// The "public" and "Asian-public" tabs leave out rows with this in Flag, so they stay off the site until it is cleared
const REVIEW = "Needs review";
const CONTACT_TO = "djchuang@multiasian.church"; // fixed here, so the form can't email anyone else
const ADDED_TO = "add@multiasian.church"; // gets the daily list of new churches
const ADDED_HOUR = 7; // sent between 7 and 8 AM in the spreadsheet's time zone
const MESSAGES_PER_DAY = 50; // Google also limits how many emails a script may send each day

function doPost(e) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return reply("busy");
  try {
    const data = JSON.parse(e.postData.contents);
    if (data.type === "church") return reply(addChurch(data));
    if (data.type === "contact") return reply(sendMessage(data));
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

// Adds one church below the last row of the tab its languages belong in. The time goes in Notes.
function addChurch(data) {
  if (data.trap) return "added"; // a hidden box that only bots fill in
  const name = clean(data.name), state = clean(data.state);
  let city = clean(data.city), url = clean(data.url, 300);
  if (!name || !city || !/^[A-Z]{2}$/.test(state)) return "missing";
  if (url && !/^https?:\/\//i.test(url)) url = "http://" + url;
  if (!/^https?:\/\/[^\s\/]+\.[^\s\/]+/i.test(url)) return "missing";
  const languages = languagesOf(data);
  if (!languages.length) return "missing";
  if (!underLimit("churches", CHURCHES_PER_DAY)) return "full";

  const canada = data.country === "Canada"; // the sheet writes these as "Burnaby, BC" and "Canada*"
  if (canada) city = `${city}, ${state}`;
  const book = SpreadsheetApp.getActive();
  const tab = languages.join() === "English" ? CHURCH_TAB : ASIAN_TAB;
  const sheet = book.getSheetByName(tab);
  const head = headings(sheet);
  const place = canada ? "Canada*" : state;
  const same = (a, b) => a.trim().toLowerCase() === b.toLowerCase();
  const nearby = [CHURCH_TAB, ASIAN_TAB].flatMap((t) => places(book.getSheetByName(t)))
    .filter((c) => same(c.city, city) && same(c.state, place));
  if (nearby.length) city = nearby[0].city.trim(); // "irvine" becomes "Irvine", which area searches need
  const repeat = nearby.some((c) => same(c.name, name));
  const region = canada ? "Canada" : (nearby.find((c) => c.region) || {}).region || "";
  const year = /^\d{4}$/.test(clean(data.year)) ? clean(data.year) : "";
  const time = Utilities.formatDate(new Date(), book.getSpreadsheetTimeZone(), "yyyy-MM-dd h:mm a z");
  const note = clean(data.note, 500);

  const row = head.map(() => "");
  const set = (title, value) => { row[column(head, title)] = value; };
  set("Church Name", name);
  set("City", city);
  set("State", place);
  set("Website URL", url);
  set("Year Started", year);
  if (tab === ASIAN_TAB) set("Language", languages.join(","));
  set("Region", region);
  set("Pastor", clean(data.pastor));
  set("Phone", clean(data.phone));
  set("Email", clean(data.email));
  set("Flag", repeat ? `${REVIEW}; Possible duplicate` : REVIEW);
  set("Notes", `Added from multiasian.church/add on ${time}${note ? `: ${note}` : ""}`);

  const at = sheet.getLastRow() + 1;
  if (at > sheet.getMaxRows()) sheet.insertRowsAfter(sheet.getMaxRows(), 1);
  // "@" is plain text, so nothing sent in can turn into a formula or a date
  sheet.getRange(at, 1, 1, row.length).setNumberFormats([row.map(() => "@")]).setValues([row]);
  // Kept until the daily email has gone out
  PropertiesService.getScriptProperties().setProperty(`${NEW}${Date.now()}`,
    JSON.stringify({ tab, name, url, place: canada ? `${city}, Canada` : `${city}, ${state}`, languages: languages.join(", "), repeat }));
  return "added";
}

const NEW = "new church ";

// The ticked languages plus anything typed in Other, with English last as in the sheet
function languagesOf(data) {
  if (!Array.isArray(data.languages)) return ["English"]; // a copy of the form from before it asked
  const typed = clean(data.otherLanguage).split(/[,;\/&]/).map((s) => clean(s)).filter(Boolean);
  const known = typed.map((t) => LANGUAGES.find((l) => l.toLowerCase() === t.toLowerCase()) || t);
  const other = known.filter((l) => !LANGUAGES.includes(l));
  const ticked = LANGUAGES.filter((l) => data.languages.includes(l) || known.includes(l));
  return [...new Set([...ticked.filter((l) => l !== "English"), ...other, ...ticked.filter((l) => l === "English")])];
}

const headings = (sheet) => sheet.getRange(1, 1, 1, sheet.getLastColumn()).getDisplayValues()[0].map((h) => h.trim());

// Where a column is, by its title. The notes column has had several titles, so any of them will do.
function column(head, title) {
  const titles = title === "Notes" ? ["Notes", "Side Notes", "Source Notes"] : [title];
  const found = titles.map((t) => head.indexOf(t)).find((i) => i >= 0);
  if (found === undefined) throw new Error(`No column named ${title}`);
  return found;
}

function places(sheet) {
  const [head, ...rows] = sheet.getDataRange().getDisplayValues();
  const titles = head.map((h) => h.trim());
  const [name, city, state, region] = ["Church Name", "City", "State", "Region"].map((t) => column(titles, t));
  return rows.map((r) => ({ name: r[name], city: r[city], state: r[state], region: r[region] }));
}

// Runs once a day. Emails the churches added since the last email, or nothing if there are none.
function sendDailyList() {
  const props = PropertiesService.getScriptProperties();
  const keys = Object.keys(props.getProperties()).filter((k) => k.startsWith(NEW)).sort();
  if (!keys.length) return;
  const churches = keys.map((k) => JSON.parse(props.getProperty(k)));
  const book = SpreadsheetApp.getActive();
  const sections = [CHURCH_TAB, ASIAN_TAB].map((tab) => {
    const list = churches.filter((c) => c.tab === tab);
    if (!list.length) return "";
    const items = list.map((c) => `${c.name}${c.repeat ? " (possible duplicate)" : ""}\n${c.place} - ${c.languages}\n${c.url}`);
    return `Added to the ${tab} tab:\n${book.getUrl()}#gid=${book.getSheetByName(tab).getSheetId()}\n\n${items.join("\n\n")}\n\n`;
  });
  MailApp.sendEmail({
    to: ADDED_TO,
    name: "MultiAsian.Church directory",
    subject: churches.length === 1 ? "1 new church to review" : `${churches.length} new churches to review`,
    body: `${sections.join("")}To put a church on the site, clear "${REVIEW}" from its Flag cell. To turn it down, delete its row.`,
  });
  keys.forEach((k) => props.deleteProperty(k)); // only after sending, so a failed email is tried again the next day
}

// Run this once in the Apps Script editor before deploying. Google asks for permission, then the daily
// email is scheduled and a test message goes to ADDED_TO. Running it again doesn't add a second schedule.
function setUpDailyEmail() {
  ScriptApp.getProjectTriggers()
    .filter((t) => t.getHandlerFunction() === "sendDailyList")
    .forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger("sendDailyList").timeBased().everyDays(1).atHour(ADDED_HOUR)
    .inTimezone(SpreadsheetApp.getActive().getSpreadsheetTimeZone()).create();
  MailApp.sendEmail({
    to: ADDED_TO,
    name: "MultiAsian.Church directory",
    subject: "Daily list of new churches is on",
    body: "On days when someone adds a church at https://multiasian.church/add/, the list comes to this address the next morning.",
  });
}

// Emails one message from /contact/. Replying to it writes to the person who sent it.
function sendMessage(data) {
  if (data.trap) return "sent"; // a hidden box that only bots fill in
  const line = (value, max) => String(value == null ? "" : value).replace(/\s+/g, " ").trim().slice(0, max);
  const name = line(data.name, 100), email = line(data.email, 100), phone = line(data.phone, 40);
  const message = String(data.message == null ? "" : data.message).trim().slice(0, 5000);
  if (!name || !message || !/^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/.test(email)) return "missing";
  if (!underLimit("messages", MESSAGES_PER_DAY)) return "full";
  MailApp.sendEmail({
    to: CONTACT_TO,
    replyTo: email,
    name: "MultiAsian.Church contact form",
    subject: `Contact form: ${name}`,
    body: `Name: ${name}\nEmail: ${email}\nPhone: ${phone || "not given"}\n\n${message}\n\n--\nSent from https://multiasian.church/contact/`,
  });
  return "sent";
}

// Run this once in the Apps Script editor before deploying. Google asks for permission to send email,
// then a test message arrives at CONTACT_TO.
function testContactEmail() {
  const answer = sendMessage({ name: "Test", email: CONTACT_TO, message: "The contact form can send email." });
  if (answer !== "sent") throw new Error(`Not sent: ${answer}`);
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
  return reply("Running: search log, new churches by language, daily list and contact form.");
}

const reply = (text) => ContentService.createTextOutput(text);

// Leading = + - @ ' would make a cell a formula
const clean = (value, max = 100) =>
  String(value == null ? "" : value).replace(/\s+/g, " ").slice(0, max).replace(/^[\s=+\-@']+/, "").trim();

// Email addresses and phone numbers are not kept. ZIP codes are.
const isPrivate = (text) => /\S@\S/.test(text) || text.replace(/\D/g, "").length >= 7;

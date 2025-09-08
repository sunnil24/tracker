// Storage and data helpers for HydroCal
// Uses chrome.storage.sync for cross-device sync

export const DEFAULTS = {
  waterGoalMl: 2500,
  calorieGoal: 2000,
  enableReminders: true,
  reminderIntervalMin: 120,
  quietHours: { start: 22, end: 7 }, // 22:00 to 07:00
  savedFoods: [
    { name: "Banana", kcal: 105, carbs: 27, protein: 1, fat: 0 },
    { name: "Egg (large)", kcal: 78, carbs: 1, protein: 6, fat: 5 }
  ],
};

// Keys: settings, waterLogs, calorieLogs, badges, streaks
const KEYS = {
  settings: "settings",
  waterLogs: "waterLogs",
  calorieLogs: "calorieLogs",
  badges: "badges",
  streaks: "streaks",
};

export function todayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export async function getSettings() {
  const data = await chrome.storage.sync.get(KEYS.settings);
  const settings = { ...DEFAULTS, ...(data[KEYS.settings] || {}) };
  return settings;
}

export async function setSettings(patch) {
  const current = await getSettings();
  const settings = { ...current, ...patch };
  await chrome.storage.sync.set({ [KEYS.settings]: settings });
  return settings;
}

export async function getWaterLogs() {
  const data = await chrome.storage.sync.get(KEYS.waterLogs);
  return data[KEYS.waterLogs] || {};
}

export async function getCalorieLogs() {
  const data = await chrome.storage.sync.get(KEYS.calorieLogs);
  return data[KEYS.calorieLogs] || {};
}

export async function addWater(amountMl, at = Date.now()) {
  const key = todayKey(new Date(at));
  const logs = await getWaterLogs();
  const day = logs[key] || { totalMl: 0, entries: [] };
  day.totalMl += amountMl;
  day.entries.push({ t: at, ml: amountMl });
  logs[key] = day;
  await chrome.storage.sync.set({ [KEYS.waterLogs]: logs });
  return { key, ...day };
}

export async function addCalorie(entry, at = Date.now()) {
  // entry: { kcal, category, name?, carbs?, protein?, fat? }
  const key = todayKey(new Date(at));
  const logs = await getCalorieLogs();
  const day = logs[key] || { totalKcal: 0, totals: { carbs: 0, protein: 0, fat: 0 }, entries: [] };
  day.totalKcal += Number(entry.kcal) || 0;
  day.totals.carbs += Number(entry.carbs || 0);
  day.totals.protein += Number(entry.protein || 0);
  day.totals.fat += Number(entry.fat || 0);
  day.entries.push({ t: at, ...entry });
  logs[key] = day;
  await chrome.storage.sync.set({ [KEYS.calorieLogs]: logs });
  return { key, ...day };
}

export async function getTodaySummary() {
  const [settings, waterLogs, calorieLogs] = await Promise.all([
    getSettings(),
    getWaterLogs(),
    getCalorieLogs(),
  ]);
  const key = todayKey();
  const w = waterLogs[key] || { totalMl: 0 };
  const c = calorieLogs[key] || { totalKcal: 0, totals: { carbs: 0, protein: 0, fat: 0 } };
  return {
    settings,
    water: w,
    calories: c,
  };
}

export async function getRange(days = 7, endDate = new Date()) {
  const [waterLogs, calorieLogs] = await Promise.all([getWaterLogs(), getCalorieLogs()]);
  const out = [];
  for (let i = days - 1; i >= 0; i--) {
    const date = new Date(endDate);
    date.setDate(endDate.getDate() - i);
    const key = todayKey(date);
    const w = waterLogs[key]?.totalMl || 0;
    const c = calorieLogs[key]?.totalKcal || 0;
    out.push({ key, waterMl: w, kcal: c });
  }
  return out;
}

export async function getSavedFoods() {
  const settings = await getSettings();
  return settings.savedFoods || [];
}

export async function saveFood(item) {
  const foods = await getSavedFoods();
  foods.push(item);
  await setSettings({ savedFoods: foods });
  return foods;
}

export async function removeSavedFood(index) {
  const foods = await getSavedFoods();
  foods.splice(index, 1);
  await setSettings({ savedFoods: foods });
  return foods;
}

export async function getBadgesAndStreaks() {
  const data = await chrome.storage.sync.get([KEYS.badges, KEYS.streaks]);
  return {
    badges: data[KEYS.badges] || { water: {}, calories: {} },
    streaks: data[KEYS.streaks] || { water: 0, calories: 0, lastDate: null },
  };
}

export async function updateStreaksAndBadges() {
  const [settings, waterLogs, calorieLogs, bs] = await Promise.all([
    getSettings(),
    getWaterLogs(),
    getCalorieLogs(),
    getBadgesAndStreaks(),
  ]);
  const today = todayKey();
  const yesterdayDate = new Date();
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterday = todayKey(yesterdayDate);
  let { streaks, badges } = bs;

  // Streaks: update based on yesterday completion
  const yW = waterLogs[yesterday]?.totalMl || 0;
  const yC = calorieLogs[yesterday]?.totalKcal || 0;
  const waterMet = yW >= (settings.waterGoalMl || DEFAULTS.waterGoalMl);
  const calMet = yC <= (settings.calorieGoal || DEFAULTS.calorieGoal) && yC > 0;

  // Reset or increment streaks only if we haven't processed today yet
  if (streaks.lastDate !== today) {
    streaks.water = waterMet ? (streaks.water || 0) + 1 : 0;
    streaks.calories = calMet ? (streaks.calories || 0) + 1 : 0;
    streaks.lastDate = today;
  }

  // Badges
  badges.water = badges.water || {};
  badges.calories = badges.calories || {};
  if (waterMet) {
    badges.water.firstGoal = true;
    if (streaks.water >= 3) badges.water.streak3 = true;
    if (streaks.water >= 7) badges.water.streak7 = true;
  }
  if (calMet) {
    badges.calories.firstWithin = true;
    if (streaks.calories >= 3) badges.calories.streak3 = true;
    if (streaks.calories >= 7) badges.calories.streak7 = true;
  }

  await chrome.storage.sync.set({ [KEYS.streaks]: streaks, [KEYS.badges]: badges });
  return { streaks, badges };
}

export function withinQuietHours(quietHours, date = new Date()) {
  const h = date.getHours();
  const start = quietHours?.start ?? DEFAULTS.quietHours.start;
  const end = quietHours?.end ?? DEFAULTS.quietHours.end;
  if (start === end) return true; // no quiet hours
  if (start < end) {
    // Quiet between start and end same day, e.g., 22 -> 7 (this condition wouldn't happen)
    return !(h >= start && h < end);
  }
  // Overnight quiet, e.g., 22 -> 7
  return !(h >= start || h < end);
}

export async function nextReminderInMinutes(now = new Date()) {
  const settings = await getSettings();
  if (!settings.enableReminders) return null;
  // If within quiet hours, schedule for end of quiet
  const isSilent = !withinQuietHours(settings.quietHours, now);
  if (isSilent) {
    // compute minutes until quiet ends
    const end = settings.quietHours?.end ?? DEFAULTS.quietHours.end;
    const d = new Date(now);
    d.setHours(end, 0, 0, 0);
    if (d <= now) d.setDate(d.getDate() + 1);
    const diffMs = d - now;
    return Math.ceil(diffMs / 60000);
  }
  return settings.reminderIntervalMin || DEFAULTS.reminderIntervalMin;
}


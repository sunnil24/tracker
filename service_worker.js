import {
  getSettings,
  nextReminderInMinutes,
  withinQuietHours,
  updateStreaksAndBadges,
  getTodaySummary,
} from './src/storage.js';

const REMINDER_ALARM = 'hydrocal_reminder';
const DAILY_ALARM = 'hydrocal_daily_rollup';

async function scheduleNextReminder() {
  const mins = await nextReminderInMinutes(new Date());
  await chrome.alarms.clear(REMINDER_ALARM);
  if (mins && mins > 0) {
    await chrome.alarms.create(REMINDER_ALARM, { delayInMinutes: Math.max(1, Math.min(mins, 60 * 24)) });
  }
}

async function ensureDailyAlarm() {
  const existing = await chrome.alarms.get(DAILY_ALARM);
  if (!existing) {
    // Schedule to run roughly at 00:05 local time, then every 24h
    const now = new Date();
    const first = new Date();
    first.setHours(0, 5, 0, 0);
    if (first <= now) first.setDate(first.getDate() + 1);
    const delayMins = Math.max(1, Math.ceil((first - now) / 60000));
    await chrome.alarms.create(DAILY_ALARM, { delayInMinutes: delayMins, periodInMinutes: 24 * 60 });
  }
}

async function maybeNotify() {
  const settings = await getSettings();
  if (!settings.enableReminders) return;
  if (!withinQuietHours(settings.quietHours, new Date())) return;
  const { water, calories } = await getTodaySummary();
  const waterRemaining = Math.max(0, (settings.waterGoalMl || 2500) - (water.totalMl || 0));
  const kcalRemaining = Math.max(0, (settings.calorieGoal || 2000) - (calories.totalKcal || 0));
  const message = `Water: ${Math.round(water.totalMl || 0)} / ${settings.waterGoalMl} ml\nCalories: ${Math.round(calories.totalKcal || 0)} / ${settings.calorieGoal} kcal`;
  try {
    await chrome.notifications.create({
      type: 'basic',
      iconUrl: 'icon128.png',
      title: 'HydroCal reminder',
      message,
      priority: 0,
    });
  } catch (e) {
    // Some platforms may not allow notifications or icon missing; ignore
  }
}

chrome.runtime.onInstalled.addListener(async () => {
  await scheduleNextReminder();
  await ensureDailyAlarm();
});

chrome.runtime.onStartup.addListener(async () => {
  await scheduleNextReminder();
  await ensureDailyAlarm();
});

chrome.storage.onChanged.addListener(async (changes, area) => {
  if (area === 'sync' && changes.settings) {
    await scheduleNextReminder();
  }
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === REMINDER_ALARM) {
    await maybeNotify();
    await scheduleNextReminder();
  } else if (alarm.name === DAILY_ALARM) {
    await updateStreaksAndBadges();
  }
});


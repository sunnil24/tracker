import { DEFAULTS, getSettings, setSettings, getSavedFoods, removeSavedFood } from './src/storage.js';

const el = (id) => document.getElementById(id);

async function load() {
  const s = await getSettings();
  el('waterGoalMl').value = s.waterGoalMl ?? DEFAULTS.waterGoalMl;
  el('calorieGoal').value = s.calorieGoal ?? DEFAULTS.calorieGoal;
  el('enableReminders').checked = !!s.enableReminders;
  el('reminderIntervalMin').value = s.reminderIntervalMin ?? DEFAULTS.reminderIntervalMin;
  el('quietStart').value = (s.quietHours?.start ?? DEFAULTS.quietHours.start);
  el('quietEnd').value = (s.quietHours?.end ?? DEFAULTS.quietHours.end);

  await renderFoods();
}

async function renderFoods(){
  const foods = await getSavedFoods();
  const root = document.getElementById('foods');
  root.innerHTML = '';
  foods.forEach((f, i) => {
    const row = document.createElement('div');
    row.className = 'food';
    const left = document.createElement('div');
    left.textContent = `${f.name} — ${f.kcal} kcal (C${f.carbs||0}/P${f.protein||0}/F${f.fat||0})`;
    const del = document.createElement('button');
    del.textContent = 'Delete';
    del.addEventListener('click', async ()=>{
      await removeSavedFood(i);
      await renderFoods();
    });
    row.appendChild(left);
    row.appendChild(del);
    root.appendChild(row);
  });
}

async function save() {
  const patch = {
    waterGoalMl: Number(el('waterGoalMl').value || DEFAULTS.waterGoalMl),
    calorieGoal: Number(el('calorieGoal').value || DEFAULTS.calorieGoal),
    enableReminders: el('enableReminders').checked,
    reminderIntervalMin: Number(el('reminderIntervalMin').value || DEFAULTS.reminderIntervalMin),
    quietHours: { start: Number(el('quietStart').value || DEFAULTS.quietHours.start), end: Number(el('quietEnd').value || DEFAULTS.quietHours.end) }
  };
  await setSettings(patch);
  const status = document.getElementById('status');
  status.textContent = 'Saved!';
  setTimeout(()=> status.textContent = '', 1500);
}

document.addEventListener('DOMContentLoaded', ()=>{
  load();
  document.getElementById('save').addEventListener('click', save);
});


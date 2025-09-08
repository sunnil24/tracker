import { getTodaySummary, addWater, addCalorie, getRange, getSavedFoods, saveFood, getBadgesAndStreaks } from './src/storage.js';

const el = (id) => document.getElementById(id);

function drawRing(canvas, value, max) {
  const ctx = canvas.getContext('2d');
  const size = canvas.width;
  const r = size/2 - 8;
  const cx = size/2, cy = size/2;
  ctx.clearRect(0,0,size,size);
  // background
  ctx.beginPath();
  ctx.strokeStyle = '#15202b';
  ctx.lineWidth = 10;
  ctx.arc(cx, cy, r, 0, Math.PI*2);
  ctx.stroke();
  // value
  const pct = Math.min(1, (max>0? value/max : 0));
  ctx.beginPath();
  const grad = ctx.createLinearGradient(0,0,size,0);
  grad.addColorStop(0,'#3bd17f');
  grad.addColorStop(1,'#4db6ff');
  ctx.strokeStyle = grad;
  ctx.lineCap = 'round';
  ctx.arc(cx, cy, r, -Math.PI/2, -Math.PI/2 + pct*2*Math.PI);
  ctx.stroke();
}

function drawBars(canvas, data, maxValue, color='#4db6ff') {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  ctx.clearRect(0,0,W,H);
  const n = data.length;
  const pad = 10; const gap = 8; const barW = (W - pad*2 - gap*(n-1)) / n;
  ctx.fillStyle = '#0f141b';
  ctx.fillRect(0,0,W,H);
  data.forEach((v, i) => {
    const h = maxValue>0 ? Math.round((v/maxValue) * (H-20)) : 0;
    const x = pad + i*(barW+gap);
    const y = H - h - 10;
    const grd = ctx.createLinearGradient(x, y, x, y+h);
    grd.addColorStop(0, color);
    grd.addColorStop(1, '#3bd17f');
    ctx.fillStyle = grd;
    ctx.fillRect(x, y, barW, h);
  });
}

async function refresh() {
  const { settings, water, calories } = await getTodaySummary();
  el('waterGoal').textContent = settings.waterGoalMl;
  el('waterTotal').textContent = Math.round(water.totalMl || 0);
  el('calGoal').textContent = settings.calorieGoal;
  el('calTotal').textContent = Math.round(calories.totalKcal || 0);

  drawRing(el('waterRing'), water.totalMl || 0, settings.waterGoalMl);
  const pct = Math.min(100, Math.round(((calories.totalKcal||0) / settings.calorieGoal) * 100));
  const bar = el('calBar');
  bar.style.width = pct + '%';
  bar.style.background = pct <= 100 ? 'linear-gradient(90deg,#3bd17f,#4db6ff)' : 'linear-gradient(90deg,#ff5e5e,#ffb020)';

  const range = await getRange(7);
  const maxW = Math.max(settings.waterGoalMl, ...range.map(d => d.waterMl));
  const maxC = Math.max(settings.calorieGoal, ...range.map(d => d.kcal));
  drawBars(el('chartWater'), range.map(d => d.waterMl), maxW, '#4db6ff');
  drawBars(el('chartCal'), range.map(d => d.kcal), maxC, '#ffb020');

  const { badges, streaks } = await getBadgesAndStreaks();
  renderBadges(badges, streaks);

  // Populate saved foods
  const saved = await getSavedFoods();
  const sel = el('savedFoods');
  sel.innerHTML = '';
  saved.forEach((f, i) => {
    const opt = document.createElement('option');
    opt.value = String(i);
    opt.textContent = `${f.name} (${f.kcal} kcal)`;
    sel.appendChild(opt);
  });
}

function renderBadges(badges, streaks){
  const c = el('badges');
  c.innerHTML = '';
  const items = [];
  if (badges.water?.firstGoal) items.push(['Water', 'First goal']);
  if (badges.water?.streak3) items.push(['Water', '3-day streak']);
  if (badges.water?.streak7) items.push(['Water', '7-day streak']);
  if (badges.calories?.firstWithin) items.push(['Calories', 'Within goal']);
  if (badges.calories?.streak3) items.push(['Calories', '3-day streak']);
  if (badges.calories?.streak7) items.push(['Calories', '7-day streak']);
  if (items.length === 0) c.textContent = 'No badges yet — keep going!';
  items.forEach(([group, name]) => {
    const b = document.createElement('span');
    b.className = 'badge';
    b.textContent = `${group}: ${name}`;
    c.appendChild(b);
  });
  const st = document.createElement('div');
  st.style.marginTop = '6px';
  st.style.color = '#8aa1b3';
  st.textContent = `Streaks — Water: ${streaks.water||0} days, Calories: ${streaks.calories||0} days`;
  c.appendChild(st);
}

function wireEvents(){
  document.querySelectorAll('button[data-water]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const ml = Number(btn.getAttribute('data-water'));
      await addWater(ml);
      refresh();
    });
  });
  el('addCustomWater').addEventListener('click', async ()=>{
    const v = Number(el('customWater').value || 0);
    if (v > 0) {
      await addWater(v);
      el('customWater').value = '';
      refresh();
    }
  });
  el('addFood').addEventListener('click', async ()=>{
    const entry = {
      name: el('foodName').value.trim() || undefined,
      kcal: Number(el('foodKcal').value || 0),
      category: el('foodCat').value,
      carbs: Number(el('foodCarbs').value || 0),
      protein: Number(el('foodProtein').value || 0),
      fat: Number(el('foodFat').value || 0),
    };
    if (entry.kcal > 0) {
      await addCalorie(entry);
      ['foodName','foodKcal','foodCarbs','foodProtein','foodFat'].forEach(id=> el(id).value='');
      refresh();
    }
  });
  el('saveFood').addEventListener('click', async ()=>{
    const item = {
      name: el('foodName').value.trim() || 'Saved food',
      kcal: Number(el('foodKcal').value || 0),
      carbs: Number(el('foodCarbs').value || 0),
      protein: Number(el('foodProtein').value || 0),
      fat: Number(el('foodFat').value || 0),
    };
    if (item.kcal > 0) {
      await saveFood(item);
      refresh();
    }
  });
  el('addSaved').addEventListener('click', async ()=>{
    const sel = el('savedFoods');
    const idx = Number(sel.value || -1);
    if (idx >= 0) {
      const saved = await (await import('./src/storage.js')).getSavedFoods();
      const f = saved[idx];
      await addCalorie({ ...f, category: el('foodCat').value });
      refresh();
    }
  });
}

document.addEventListener('DOMContentLoaded', async () => {
  wireEvents();
  refresh();
});


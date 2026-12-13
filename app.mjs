import { PERIODS, SEMESTER, minutesAt, resultsFor, shanghaiNow, teachingDay, timeLabel } from './query.mjs';

const el = id => document.getElementById(id);
const dateInput = el('date');
const timeInput = el('time');
const durationInput = el('duration');
const searchInput = el('search');
const status = el('status');
const roomGrid = el('rooms');
const more = el('more');
const weekday = ['一','二','三','四','五','六','日'];
const cutoff = PERIODS.at(-1)[1];
let timetable;
let building = '';
let live = true;
let limit = 12;
let lastClock = '';

function setNow() {
  const now = shanghaiNow();
  dateInput.value = now.date;
  timeInput.value = now.time;
  lastClock = now.date + ' ' + now.time;
  el('clock').textContent = '上海时间 ' + now.time;
}

function empty(message) {
  const note = document.createElement('p');
  note.className = 'empty';
  note.textContent = message;
  roomGrid.replaceChildren(note);
  more.hidden = true;
}

function durationText(n) {
  if (n < 60) return n + ' 分钟';
  return Math.floor(n / 60) + ' 小时' + (n % 60 ? ' ' + n % 60 + ' 分钟' : '');
}

function render() {
  if (!timetable) return;
  const start = minutesAt(timeInput.value);
  const day = teachingDay(dateInput.value);
  let warning;
  if (day.kind === 'outside') warning = '请选择 2026-09-07 至 2027-01-24 之间的日期。';
  else if (day.kind === 'holiday') warning = '该日属于学校公布的节假日，教室开放请以通知为准。';
  else if (!(start >= PERIODS[0][0] && start < cutoff)) warning = '可查询时段为 08:00 至 21:20。你可以选择其他开始时间。';
  el('hero-count').textContent = '—';
  el('hero-label').textContent = live ? '此刻符合条件的教室' : '所选时段符合条件的教室';
  if (warning) {
    status.textContent = '该时段暂不提供查询结果';
    empty(warning);
    return;
  }
  const rooms = resultsFor(
    timetable.rooms, day, start, Number(durationInput.value), building,
    searchInput.value.trim().replace(/\s+/g, '').toUpperCase(),
  );
  el('hero-count').textContent = rooms.length;
  const dayName = '第 ' + day.week + ' 周星期' + weekday[day.day];
  const notice = day.week >= 17 ? ' · 考试周安排请另行核实' : '';
  status.textContent = (day.substituted ? '按调休课表 · ' : '') + dayName + ' · ' + rooms.length + ' 间符合条件' + notice;
  if (!rooms.length) {
    empty('没有找到符合条件的教室。可以放宽空闲时长、切换楼栋或换个时间。');
    return;
  }
  const fragment = document.createDocumentFragment();
  for (const room of rooms.slice(0, limit)) {
    const card = el('room-template').content.cloneNode(true);
    card.querySelector('h3').textContent = room.id;
    card.querySelector('.span').textContent = '空 ' + durationText(room.duration);
    card.querySelector('p').textContent = room.next === null ? '今日后续无排课' : timeLabel(room.next) + ' 开始上课';
    const blocks = card.querySelector('.periods');
    blocks.setAttribute('aria-label', '当天排课');
    PERIODS.forEach(([a, b, name], i) => {
      const block = document.createElement('span');
      block.className = room.occupied[i] ? 'busy' : '';
      block.textContent = name;
      block.title = timeLabel(a) + '–' + timeLabel(b) + (room.occupied[i] ? ' 有排课' : ' 无排课');
      block.setAttribute('aria-label', block.title);
      blocks.append(block);
    });
    fragment.append(card);
  }
  roomGrid.replaceChildren(fragment);
  more.hidden = rooms.length <= limit;
  more.textContent = '显示更多教室（还剩 ' + Math.max(0, rooms.length - limit) + ' 间）';
}

dateInput.min = SEMESTER.start;
dateInput.max = SEMESTER.end;
setNow();
el('filters').addEventListener('submit', e => e.preventDefault());
el('now').addEventListener('click', () => {
  live = true;
  setNow();
  limit = 12;
  render();
});
[dateInput, timeInput, durationInput, searchInput].forEach(input => {
  input.addEventListener('input', () => {
    if (input === dateInput || input === timeInput) live = false;
    limit = 12;
    render();
  });
});
document.querySelectorAll('[data-building]').forEach(button => {
  button.addEventListener('click', () => {
    building = button.dataset.building;
    document.querySelectorAll('[data-building]').forEach(b => b.setAttribute('aria-pressed', String(b === button)));
    limit = 12;
    render();
  });
});
more.addEventListener('click', () => {
  limit += 20;
  render();
  if (more.hidden) roomGrid.lastElementChild?.scrollIntoView({block:'nearest'});
});
setInterval(() => {
  const now = shanghaiNow();
  el('clock').textContent = '上海时间 ' + now.time;
  if (live && lastClock !== now.date + ' ' + now.time) {
    setNow();
    render();
  }
}, 15_000);

async function loadLibrary() {
  const info = el('library-status');
  try {
    const remote = 'https://raw.githubusercontent.com/InnJan/ecust-study-map/library-data/library-counts.json';
    const sources = [remote, './library-counts.json'];
    let data;
    for (const source of sources) {
      try {
        const response = await fetch(source, {signal: AbortSignal.timeout(5500), cache:'no-store'});
        if (!response.ok) continue;
        const candidate = await response.json();
        if (Number.isSafeInteger(candidate.fengxian) && Number.isSafeInteger(candidate.xuhui)
            && candidate.fengxian >= 0 && candidate.xuhui >= 0 && Number.isFinite(Date.parse(candidate.fetchedAt))) {
          data = candidate;
          break;
        }
      } catch {
        // Use the published snapshot if the refresh branch is unreachable.
      }
    }
    if (!data) throw new Error('occupancy unavailable');
    ['fengxian', 'xuhui'].forEach(campus => {
      el(campus).textContent = data[campus].toLocaleString('zh-CN') + ' 人';
    });
    const old = Date.now() - Date.parse(data.fetchedAt) > 35 * 60_000;
    const timestamp = new Intl.DateTimeFormat('zh-CN', {
      timeZone:'Asia/Shanghai', month:'numeric', day:'numeric', hour:'2-digit', minute:'2-digit', hourCycle:'h23',
    }).format(new Date(data.fetchedAt));
    info.textContent = (old ? '上次记录 · ' : '馆方人数 · ') + timestamp + '（上海时间）'
      + (old ? '。实时人数请连接校园网后查询。' : '');

  } catch {
    info.textContent = '暂无馆方人数记录。实时人数请连接校园网后查询。';
    ['fengxian', 'xuhui'].forEach(campus => { el(campus).textContent = '—'; });
  }
}
loadLibrary();
setInterval(loadLibrary, 180_000);
fetch('./schedule.json').then(r => {
  if (!r.ok) throw new Error('schedule unavailable');
  return r.json();
}).then(data => {
  timetable = data;
  el('data-meta').textContent = data.term + ' · 覆盖 ' + data.rooms.length + ' 间教室';
  render();
}).catch(() => {
  el('data-meta').textContent = '排课数据暂时无法读取';
  empty('请刷新页面后再试。');
});

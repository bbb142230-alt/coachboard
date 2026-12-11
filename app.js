const screen = document.querySelector('#screen');
const views = {
  home: ['대시보드', '이번 주 훈련 진행 상황을 확인하세요.', home],
  students: ['학생 관리', '학생별 훈련 현황을 확인하세요.', () => placeholder('학생 등록')],
  training: ['훈련 관리', '운동 일정과 수행 상태를 관리하세요.', () => placeholder('훈련 일정')],
  records: ['실기기록', '종목별 실기기록 변화를 확인하세요.', () => placeholder('종목별 기록')],
};

function panel(title, content) {
  return `<section class="panel"><h2>${title}</h2>${content}</section>`;
}

function empty(message) {
  return `<p class="empty">${message}</p>`;
}

function placeholder(title) {
  return panel(title, empty('이 화면의 기능은 다음 제작 단계에서 추가합니다.'));
}

function home() {
  return `<section class="panel hero"><div><h2>주간 훈련</h2><p>학생 일정과 훈련 기록을 한 곳에서 관리하세요.</p></div>
    <a class="button secondary" href="#training">훈련 관리</a></section>`;
}

function render() {
  const route = location.hash.slice(1);
  const page = Object.hasOwn(views, route) ? route : 'home';
  const [title, description, content] = views[page];
  for (const link of document.querySelectorAll('nav a')) {
    link.removeAttribute('aria-current');
    if (link.hash === '#' + page) link.setAttribute('aria-current', 'page');
  }
  document.title = title + ' | 코치보드';
  screen.innerHTML = `<header><h1>${title}</h1><p class="muted">${description}</p></header>${content()}`;
}

window.addEventListener('hashchange', render);

// 2. 학생 등록과 브라우저 저장
const storageKey = 'coachboard-v1';
let data = { students: [], sessions: [], records: [] };
try {
  const saved = JSON.parse(localStorage.getItem(storageKey));
  if (saved && ['students', 'sessions', 'records'].every(key => Array.isArray(saved[key]))) {
    data = saved;
  }
} catch (error) {
  console.warn('저장된 데이터를 읽을 수 없습니다.', error);
}

function save(change) {
  const updated = structuredClone(data);
  change(updated);
  try {
    localStorage.setItem(storageKey, JSON.stringify(updated));
  } catch {
    alert('브라우저에 저장할 수 없습니다. 저장 공간과 브라우저 설정을 확인하세요.');
    return false;
  }
  data = updated;
  render();
  return true;
}

function escapeHTML(value) {
  const element = document.createElement('span');
  element.textContent = value;
  return element.innerHTML.replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

function list(items, message) {
  return items.length ? `<ul class="list">${items.join('')}</ul>` : empty(message);
}

function studentName(id) {
  return data.students.find(student => student.id === id)?.name || '학생';
}

function students() {
  const form = `<form id="student-form">
    <label>학생 이름<input name="name" required maxlength="30" placeholder="예: 테스트 학생"></label>
    <button>학생 등록</button><p class="feedback" role="status"></p>
  </form>`;
  const rows = data.students.map(student => {
    const sessions = data.sessions.filter(session => session.studentId === student.id);
    const finished = sessions.filter(session => session.completed).length;
    return `<li><div><strong>${escapeHTML(student.name)}</strong>
      <small>전체 ${sessions.length}건 · 완료 ${finished}건 · 미완료 ${sessions.length - finished}건</small></div>
      <a href="#training" data-student="${student.id}">훈련 보기</a></li>`;
  });
  return panel('학생 등록', form) + panel('학생 목록', list(rows, '등록된 학생이 없습니다.'));
}

views.students[2] = students;
screen.addEventListener('submit', event => {
  if (event.target.id !== 'student-form') return;
  event.preventDefault();
  const name = new FormData(event.target).get('name').trim();
  if (!name || data.students.some(student => student.name === name)) {
    event.target.querySelector('.feedback').textContent = name
      ? '같은 이름이 있습니다. 이름에 반이나 번호를 붙여 구분하세요.' : '학생 이름을 입력하세요.';
    return;
  }
  save(next => next.students.push({ id: crypto.randomUUID(), name }));
});

// 3. 훈련 일정, 완료 상태, 재훈련 주기
const sports = { jump: ['제자리멀리뛰기', 'cm'], sprint: ['100m 달리기', '초'], ball: ['메디신볼 던지기', 'm'], reach: ['앉아 윗몸 앞으로 굽히기', 'cm'] };
let studentFilter = '';
let dashboardStudent = '';
let editSessionId = '';

function today() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

function addDays(date, days) {
  const value = new Date(date + 'T00:00:00Z');
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

function thisWeek() {
  const now = today();
  const weekday = new Date(now + 'T00:00:00Z').getUTCDay();
  const start = addDays(now, -((weekday + 6) % 7));
  return { start, end: addDays(start, 6) };
}

function dueSessions() {
  const latest = new Map();
  for (const session of data.sessions) {
    if (!session.completed) continue;
    const key = session.studentId + '|' + session.sport;
    const previous = latest.get(key);
    if (!previous || previous.completed <= session.completed) latest.set(key, session);
  }
  return [...latest.values()].filter(session =>
    addDays(session.completed, session.rest) <= today() &&
    !data.sessions.some(other => other.studentId === session.studentId && other.sport === session.sport &&
      !other.completed && other.date >= session.completed));
}

function options(values, selected) {
  return values.map(([value, label]) =>
    `<option value="${escapeHTML(value)}"${value === selected ? ' selected' : ''}>${escapeHTML(label)}</option>`).join('');
}

function studentOptions(selected) {
  return options(data.students.map(student => [student.id, student.name]), selected);
}

function sportOptions(selected) {
  return options(Object.entries(sports).map(([key, [label, unit]]) => [key, `${label} (${unit})`]), selected);
}

function sessionRows(sessions, controls = false) {
  return [...sessions].sort((a, b) => a.date.localeCompare(b.date)).map(session => {
    const status = session.completed ? '완료' : session.date < today() ? '기한 지남' : '예정';
    const tagClass = session.completed ? 'done' : session.date < today() ? 'late' : '';
    const detail = session.completed ? ` · 완료 ${session.completed} · 재훈련 기준일 ${addDays(session.completed, session.rest)}` : '';
    return `<li><div><strong>${escapeHTML(studentName(session.studentId))} · ${sports[session.sport][0]}</strong>
      <small>${session.date} · 휴식 ${session.rest}일${detail}</small>
      ${controls ? `<details><summary>일정 및 수행 관리</summary>
        <div class="controls"><button type="button" class="secondary" data-edit="${session.id}">일정 수정</button>
        <form data-complete="${session.id}">
        ${session.completed ? '<button class="secondary">완료 취소</button>' : `<label>실제 수행일<input type="date" name="completed" required value="${today()}" max="${today()}"></label><button>완료 처리</button>`}
        </form></div></details>` : ''}</div>
      <span class="tag ${tagClass}">${status}</span></li>`;
  });
}

function dueRows(sessions) {
  return sessions.map(session => `<li><div><strong>${escapeHTML(studentName(session.studentId))} · ${sports[session.sport][0]}</strong>
    <small>최근 완료 ${session.completed} · 휴식 ${session.rest}일</small></div>
    <span class="tag late">${addDays(session.completed, session.rest)}부터</span></li>`);
}

function training() {
  if (!data.students.length) return panel('훈련 일정', '<a href="#students">학생을 먼저 등록하세요.</a>');
  const edit = data.sessions.find(session => session.id === editSessionId);
  const selected = session => !studentFilter || session.studentId === studentFilter;
  const form = `<form id="training-form">
    <label>학생<select name="student" required>${studentOptions(edit?.studentId || studentFilter)}</select></label>
    <label>종목<select name="sport" required>${sportOptions(edit?.sport)}</select></label>
    <label>예정일<input name="date" type="date" required min="2000-01-01" max="2099-12-31" value="${edit?.date || today()}"></label>
    <label>휴식 기간 (일)<input name="rest" type="number" required min="1" max="365" value="${edit?.rest || 2}"></label>
    <button>${edit ? '수정 저장' : '일정 추가'}</button>
    ${edit ? '<button type="button" class="secondary" data-cancel-edit>수정 취소</button>' : ''}
    <p class="feedback" role="status"></p>
  </form>`;
  return panel(edit ? '훈련 일정 수정' : '새 훈련 일정', form) +
    panel('훈련 목록', `<label>조회할 학생<select id="student-filter">${options([['', '전체 학생']], studentFilter)}${studentOptions(studentFilter)}</select></label>` +
      list(sessionRows(data.sessions.filter(selected), true), '이 학생의 훈련 일정이 없습니다.')) +
    panel('재훈련 필요', list(dueRows(dueSessions().filter(selected)), '재훈련이 필요한 종목이 없습니다.'));
}

function dashboard(extra = '') {
  const { start, end } = thisWeek();
  const selected = session => !dashboardStudent || session.studentId === dashboardStudent;
  const week = data.sessions.filter(session => selected(session) && session.date >= start && session.date <= end);
  const pending = data.sessions.filter(session => selected(session) && !session.completed && session.date <= end);
  const due = dueSessions().filter(selected);
  const counts = [['완료 (이번 주 일정)', week.filter(session => session.completed).length, '건'], ['이번 주 일정', week.length, '건'],
    ['미완료 (이번 주까지)', pending.length, '건'], ['재훈련 필요', due.length, '종목']];
  return `<section class="panel hero"><div><h2>이번 주 훈련</h2><p>${start} ~ ${end} · 한국 시간</p></div>
    <a class="button secondary" href="#training">훈련 일정 관리</a></section>
    ${panel('학생별 훈련 현황', `<label>조회할 학생<select id="dashboard-student">
      ${options([['', '전체 학생']], dashboardStudent)}${studentOptions(dashboardStudent)}</select></label>`)}
    <div class="stats">${counts.map(([label, value, unit]) => `<div class="panel"><small>${label}</small><strong class="stat">${value}<small> ${unit}</small></strong></div>`).join('')}</div>
    ${extra}<div class="split">${panel('이번 주 일정', list(sessionRows(week), '이번 주에 등록된 일정이 없습니다.'))}
      ${panel('미완료 운동', list(sessionRows(pending), '이번 주까지 남은 미완료 운동이 없습니다.'))}</div>
    ${panel('재훈련 필요', list(dueRows(due), '휴식 기간이 지난 종목이 없습니다.'))}`;
}

views.home[2] = dashboard;
views.training[2] = training;

screen.addEventListener('change', event => {
  const { id, value } = event.target;
  if (id === 'student-filter') studentFilter = value;
  else if (id === 'dashboard-student') dashboardStudent = value;
  else return;
  render();
  document.getElementById(id).focus();
});

screen.addEventListener('click', event => {
  const student = event.target.closest('[data-student]');
  if (student) studentFilter = student.dataset.student;
  const edit = event.target.closest('[data-edit]');
  const cancel = event.target.closest('[data-cancel-edit]');
  if (edit || cancel) {
    editSessionId = edit?.dataset.edit || '';
    render();
    document.querySelector('#training-form select').focus();
  }
});

screen.addEventListener('submit', event => {
  const form = event.target;
  const fields = new FormData(form);
  if (form.id === 'training-form') {
    event.preventDefault();
    const studentId = fields.get('student');
    const sport = fields.get('sport');
    const date = fields.get('date');
    const rest = Number(fields.get('rest'));
    const target = data.sessions.find(session => session.id === editSessionId);
    if (data.sessions.some(session => session.id !== editSessionId && session.studentId === studentId &&
        session.sport === sport && session.date === date)) {
      form.querySelector('.feedback').textContent = '같은 학생, 종목, 날짜의 일정이 이미 있습니다.';
      return;
    }
    if (target?.completed && (target.studentId !== studentId || target.sport !== sport)) {
      form.querySelector('.feedback').textContent = '완료된 일정의 학생이나 종목을 바꾸려면 완료를 먼저 취소하세요.';
      return;
    }
    const session = { id: target?.id || crypto.randomUUID(), studentId, sport, date, rest, completed: target?.completed || '' };
    const previousEdit = editSessionId;
    editSessionId = '';
    if (!save(next => {
      const index = next.sessions.findIndex(item => item.id === session.id);
      if (index === -1) next.sessions.push(session);
      else next.sessions[index] = session;
    })) editSessionId = previousEdit;
  }

  if (form.dataset.complete) {
    event.preventDefault();
    const completed = fields.get('completed') || '';
    if (completed && completed > today()) return;
    save(next => {
      next.sessions.find(session => session.id === form.dataset.complete).completed = completed;
    });
  }
});

// 4. 실기기록 입력과 종목별 그래프
let recordStudent = '';
let recordSport = 'jump';

function chart(records, unit) {
  if (!records.length) return empty('선택한 학생과 종목의 기록이 없습니다.');
  const values = records.map(record => record.value);
  const low = Math.min(...values);
  const high = Math.max(...values);
  const first = Date.parse(records[0].date);
  const last = Date.parse(records.at(-1).date);
  const points = records.map(record => [
    first === last ? 290 : 32 + 516 * (Date.parse(record.date) - first) / (last - first),
    low === high ? 87 : 140 - 106 * (record.value - low) / (high - low),
  ]);
  const pointList = points.map(point => point.join(',')).join(' ');
  const dots = points.map(([x, y], index) => `<circle cx="${x}" cy="${y}" r="4" fill="#2455cc">
    <title>${records[index].date} · ${records[index].value} ${unit}</title></circle>`).join('');
  return `<svg class="chart" viewBox="0 0 580 174" role="img" aria-label="날짜별 기록 변화 그래프">
    <path d="M32 34H548 M32 87H548 M32 140H548" stroke="#ccd9ef" fill="none"/>
    <polyline points="${pointList}" fill="none" stroke="#2455cc" stroke-width="3"/>
    ${dots}
  </svg><p class="muted">${records[0].date} ~ ${records.at(-1).date} · 범위 ${low} ~ ${high} ${unit}</p>`;
}

function records() {
  if (!data.students.length) return panel('실기기록', '<a href="#students">학생을 먼저 등록하세요.</a>');
  const student = recordStudent || data.students[0].id;
  const [label, unit] = sports[recordSport];
  const selected = data.records.filter(item => item.studentId === student && item.sport === recordSport)
    .sort((a, b) => a.date.localeCompare(b.date));
  const latest = selected.at(-1);
  const best = selected.reduce((bestSoFar, current) => {
    if (!bestSoFar) return current;
    return (recordSport === 'sprint' ? current.value < bestSoFar.value : current.value > bestSoFar.value)
      ? current : bestSoFar;
  }, null);
  return panel('기록 입력', `<form id="record-form">
    <label>학생<select id="record-student" name="student">${studentOptions(student)}</select></label>
    <label>종목<select id="record-sport" name="sport">${sportOptions(recordSport)}</select></label>
    <label>측정일<input type="date" name="date" required min="2000-01-01" max="${today()}" value="${today()}"></label>
    <label>기록 (${unit})<input type="number" name="value" required step="0.01"
      min="${recordSport === 'reach' ? -100 : 0.01}" max="10000"></label>
    <button>기록 저장</button><p class="feedback" role="status"></p></form>
    <p class="muted">같은 학생·종목·측정일의 기록을 저장하면 해당 날짜의 값이 갱신됩니다.</p>`) +
    panel(`${escapeHTML(studentName(student))} · ${label}`, latest
      ? `<p>최근 <strong>${latest.value} ${unit}</strong> · 최고 <strong>${best.value} ${unit}</strong></p>` + chart(selected, unit)
      : chart(selected, unit)) +
    panel('측정 내역', list([...selected].reverse().map(record =>
      `<li><span>${record.date}</span><strong>${record.value} ${unit}</strong></li>`), '등록된 기록이 없습니다.'));
}

views.records[2] = records;
screen.addEventListener('change', event => {
  if (event.target.id === 'record-student') recordStudent = event.target.value;
  else if (event.target.id === 'record-sport') recordSport = event.target.value;
  else return;
  const form = event.target.form;
  const date = form.elements.date.value;
  const value = form.elements.value.value;
  render();
  const updated = document.querySelector('#record-form');
  updated.elements.date.value = date;
  if (event.target.id === 'record-student') updated.elements.value.value = value;
  document.getElementById(event.target.id).focus();
});

screen.addEventListener('submit', event => {
  if (event.target.id !== 'record-form') return;
  event.preventDefault();
  const fields = new FormData(event.target);
  const entry = { studentId: fields.get('student'), sport: fields.get('sport'),
    date: fields.get('date'), value: Number(fields.get('value')) };
  save(next => {
    const index = next.records.findIndex(record => record.studentId === entry.studentId &&
      record.sport === entry.sport && record.date === entry.date);
    if (index === -1) next.records.push(entry);
    else next.records[index] = entry;
  });
});

// 5. 실시간 날씨 조회
const locations = {
  knsu: ['한국체대 · 서울 송파', 37.521, 127.131],
  uijeongbu: ['의정부', 37.738, 127.034],
  gangneung: ['강릉', 37.752, 128.876],
};
let locationKey = 'knsu';
let weatherRequest;

function weatherPanel() {
  return panel('훈련 지역 날씨', `<div class="controls">
    <label>훈련 지역<select id="weather-location">${options(
      Object.entries(locations).map(([key, [name]]) => [key, name]), locationKey)}</select></label>
    <button type="button" id="weather-refresh" class="secondary">새로고침</button></div>
    <div id="weather-result" class="weather" aria-live="polite"></div>
    <small>모델 기반 현재 날씨 · 한국 시간 · <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a></small>`);
}

async function loadWeather() {
  weatherRequest?.abort();
  const result = document.querySelector('#weather-result');
  if (!result) return;
  const request = new AbortController();
  weatherRequest = request;
  const timeout = setTimeout(() => request.abort('timeout'), 9000);
  const [, latitude, longitude] = locations[locationKey];
  const params = new URLSearchParams({
    latitude, longitude, current: 'temperature_2m,precipitation',
    hourly: 'precipitation_probability', forecast_days: 2, timezone: 'Asia/Seoul',
  });
  result.textContent = '날씨를 불러오는 중…';
  try {
    const response = await fetch('https://api.open-meteo.com/v1/forecast?' + params, { signal: request.signal });
    if (!response.ok) throw new Error('Weather HTTP ' + response.status);
    const { current, hourly } = await response.json();
    if (!current?.time || !Number.isFinite(current.temperature_2m) || !Number.isFinite(current.precipitation)) {
      throw new Error('Weather data missing');
    }
    const upcoming = (hourly?.time || []).map((time, index) => [time, hourly.precipitation_probability[index]])
      .filter(([time, probability]) => time > current.time && Number.isFinite(probability)).slice(0, 3);
    const forecast = upcoming.map(([time, probability]) =>
      `${time.slice(5, 10)} ${time.slice(11, 16)} ${probability}%`).join(' · ');
    result.innerHTML = `<p><strong>${current.temperature_2m} °C</strong> · 강수량 <strong>${current.precipitation} mm</strong></p>
      <p class="muted">${escapeHTML(current.time.replace('T', ' '))} 기준</p>
      <p>다음 시간대 강수확률 · ${forecast || '자료 없음'}</p>`;
  } catch {
    if (result.isConnected && weatherRequest === request &&
        (!request.signal.aborted || request.signal.reason === 'timeout')) {
      result.textContent = '날씨를 불러오지 못했습니다. 새로고침으로 다시 시도하세요.';
    }
  } finally {
    clearTimeout(timeout);
  }
}

views.home[2] = () => dashboard(weatherPanel());
window.addEventListener('hashchange', loadWeather);
screen.addEventListener('change', event => {
  if (event.target.id === 'weather-location') locationKey = event.target.value;
  else if (event.target.id !== 'dashboard-student') return;
  loadWeather();
});
screen.addEventListener('click', event => {
  if (event.target.id === 'weather-refresh') loadWeather();
});

render();
loadWeather();

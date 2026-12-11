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
render();

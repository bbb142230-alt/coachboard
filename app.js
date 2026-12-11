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
render();

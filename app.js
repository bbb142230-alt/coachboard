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
render();

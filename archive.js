const byId = new Map(records.map(record => [record.id, record]));
const locations = records.filter(record => record.position);
const pins = document.querySelector('#map-pins');
const mapInfo = document.querySelector('#map-info');
const filters = document.querySelector('#filters');
const search = document.querySelector('#search');
const statusFilter = document.querySelector('#status');
const cards = document.querySelector('#archive-cards');
const resultCount = document.querySelector('#result-count');
let category = 'all';
let selectedPlace = 'station';

function node(tag, className, content) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (content) el.textContent = content;
  return el;
}

function recordLink(id, className = 'record-link', label = byId.get(id).name) {
  const link = node('a', className, label);
  link.href = '#archive-' + id;
  return link;
}

function related(record) {
  const group = node('div', 'related');
  group.append(...record.relations.map(id => recordLink(id)));
  return group;
}

function selectPlace(id) {
  selectedPlace = id;
  const record = byId.get(id);
  for (const pin of pins.children) {
    pin.setAttribute('aria-pressed', String(pin.dataset.place === id));
  }
  mapInfo.replaceChildren(
    node('p', 'eyebrow', record.anomaly ? '异常停靠' : '城市地点'),
    node('h3', '', record.name),
    node('p', 'map-summary', record.summary),
    node('p', 'related-label', '关联档案'),
    related(record),
    recordLink(id, 'open-record', '查看地点详情'),
  );
}

for (const place of locations) {
  const pin = node('button', 'pin' + (place.anomaly ? ' anomaly' : ''));
  pin.type = 'button';
  pin.dataset.place = place.id;
  pin.style.left = place.position[0] + '%';
  pin.style.top = place.position[1] + '%';
  if (place.position[0] > 76) pin.classList.add('label-left');
  pin.append(node('span', 'point'), node('span', 'pin-name', place.short));
  pin.setAttribute('aria-label', place.name);
  pin.addEventListener('click', () => selectPlace(place.id));
  pins.append(pin);
}
selectPlace(selectedPlace);

function renderCards() {
  const query = search.value.trim().toLocaleLowerCase();
  const matches = records.filter(record => {
    if (category !== 'all' && record.category !== category) return false;
    if (statusFilter.value && record.status !== statusFilter.value) return false;
    if (!query) return true;
    return [record.name, record.number, record.era, record.risk, record.status, record.summary, record.body]
      .join(' ').toLocaleLowerCase().includes(query);
  });

  cards.replaceChildren();
  resultCount.textContent = '共 ' + matches.length + ' 份档案';
  if (!matches.length) {
    cards.append(node('p', 'empty', '没有找到对应档案。试试其他关键词，或切换到「全部」。'));
    return;
  }
  for (const record of matches) {
    const details = node('details', 'card');
    details.id = 'archive-' + record.id;
    const summary = node('summary');
    const labels = node('span', 'card-labels');
    labels.appendChild(node('span', 'card-type', record.number || categories[record.category]));
    labels.appendChild(node('span', 'card-status', record.status));
    summary.append(labels, node('span', 'card-title', record.name), node('span', 'card-summary', record.summary));
    const body = node('div', 'card-body');
    if (record.risk) body.appendChild(node('p', 'risk', '危险等级 · ' + record.risk));
    body.append(node('p', '', record.body), node('p', 'related-label', '关联档案'), related(record));
    details.append(summary, body);
    cards.appendChild(details);
  }
}

function setFilter(next) {
  category = next;
  for (const button of filters.children) {
    button.setAttribute('aria-pressed', String(button.dataset.filter === category));
  }
  renderCards();
}

for (const [id, title] of Object.entries(categories)) {
  const button = node('button', '', title);
  button.type = 'button';
  button.dataset.filter = id;
  button.addEventListener('click', () => setFilter(id));
  filters.append(button);
}
search.addEventListener('input', renderCards);
statusFilter.addEventListener('change', renderCards);
setFilter('all');

const timeline = document.querySelector('#timeline-list');
for (const id of timelineIds) {
  const record = byId.get(id);
  const item = node('li');
  const title = node('h3');
  title.appendChild(recordLink(id, 'timeline-link'));
  item.append(node('span', 'era', record.era), title, node('p', '', record.summary));
  timeline.appendChild(item);
}

function revealRecord(id) {
  const record = byId.get(id);
  if (!record) return;
  let details = document.getElementById('archive-' + id);
  if (!details) {
    search.value = '';
    statusFilter.value = '';
    setFilter(record.category);
    details = document.getElementById('archive-' + id);
  }
  if (record.position) selectPlace(id);
  details.open = true;
  details.querySelector('summary').focus({ preventScroll: true });
  details.scrollIntoView({ block: 'start' });
}

function revealFromHash() {
  if (location.hash.startsWith('#archive-')) revealRecord(location.hash.slice(9));
}

document.addEventListener('click', event => {
  const link = event.target.closest('a[href^="#archive-"]');
  if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  if (location.hash !== link.hash) history.pushState(null, '', link.hash);
  revealRecord(link.hash.slice(9));
});
window.addEventListener('hashchange', revealFromHash);
revealFromHash();

const mapArt = document.querySelector('#map-art');
const canvas = document.querySelector('#city-map');
const ctx = canvas.getContext('2d');
const drawMap = () => {
  if (!ctx) return;
  const { width, height } = mapArt.getBoundingClientRect();
  if (!width || !height) return;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  ctx.setTransform(width * ratio / 100, 0, 0, height * ratio / 100, 0, 0);

  function line(points, color, weight, dash = []) {
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    for (const point of points.slice(1)) ctx.lineTo(...point);
    ctx.strokeStyle = color;
    ctx.lineWidth = weight;
    ctx.setLineDash(dash);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.fillStyle = '#f1e9d8';
  ctx.fillRect(0, 0, 100, 100);
  const river = [[-4,87],[12,83],[22,75],[36,67],[45,56],[57,55],[69,47],[76,39],[83,20],[104,9]];
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  ctx.save();
  ctx.translate(49, 52);
  ctx.rotate(-0.15);
  ctx.translate(-49, -52);
  for (let x = -8; x < 109; x += 3.6) {
    for (let y = -10; y < 110; y += 4.8) {
      const value = 0.5 + 0.5 * Math.sin(x * 3.17 + y * 8.71);
      const outside = x > 73 && y > 69;
      if (value < (outside ? 0.58 : 0.18)) continue;
      ctx.fillStyle = value > 0.65 ? '#dfd5c0' : '#e7decc';
      ctx.fillRect(x, y, 1.3 + value * 1.55, 2.3 + value * 1.6);
    }
  }
  for (let x = 0; x <= 110; x += 12) line([[x,-12],[x,112]], '#c5bba6', 0.23);
  for (let y = 0; y <= 108; y += 12) line([[-12,y],[110,y]], '#c5bba6', 0.23);
  ctx.restore();

  line(river, '#699eac', 7.7);
  line(river, '#a5cdd8', 7);
  line(river, '#75a9b8', 0.35, [1,1]);
  line([[3,60],[16,55],[29,56],[40,47],[51,47],[58,38],[69,38],[81,31],[98,34]], '#8b806c', 0.35);
  line([[16,11],[28,23],[35,39],[49,59],[52,79],[65,98]], '#a1947c', 0.3);
  line([[9,92],[28,69],[41,65],[51,47],[65,51],[73,60],[84,54],[96,48]], '#76501b', 0.38);
  line([[65,51],[68,40],[71,31]], '#a83521', 0.39, [1.05,0.9]);

  ctx.save();
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.fillStyle = '#464035';
  ctx.font = (width < 440 ? '10' : '12') + 'px sans-serif';
  ctx.fillText('中心城', width * 0.14, height * 0.45);
  ctx.fillText('洛水', width * 0.50, height * 0.64);
  ctx.fillText('门外地域', width * 0.74, height * 0.82);
  ctx.restore();
};
new ResizeObserver(drawMap).observe(mapArt);
drawMap();

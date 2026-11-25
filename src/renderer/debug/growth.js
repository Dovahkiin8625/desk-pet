/**
 * 调试控制台的「成长」分区：看与改成长系统的数据。
 *
 * 这里只管界面：改数据的动作都交给主进程（`growth:apply` / `growth:reset`），
 * 改完把主进程返回的新状态画回来。
 */

let surface = null;
let view = null;
let root = null;
/** 画一遍时记下的输入框，改数据时从这儿取值。 */
let refs = {};
/** 上一次画过的内容签名：没变就不重画（免得打字时焦点被冲掉）。 */
let sig = '';

/** 数字输入框。 */
function numberInput(value, min = 0) {
  const input = document.createElement('input');
  input.type = 'number';
  input.min = String(min);
  input.value = String(value ?? 0);
  input.className = 'dp-input';
  return input;
}

/** 文本输入框。 */
function textInput(value) {
  const input = document.createElement('input');
  input.type = 'text';
  input.value = String(value ?? '');
  input.className = 'dp-input';
  return input;
}

/** 一个带标题的输入项。 */
function field(label, input) {
  const wrap = document.createElement('label');
  wrap.className = 'field';
  const span = document.createElement('span');
  span.textContent = label;
  wrap.append(span, input);
  return wrap;
}

/** 一张卡片。 */
function card(title, nodes) {
  const box = document.createElement('div');
  box.className = 'dp-card growth-card';
  const head = document.createElement('div');
  head.className = 'ov-title';
  head.textContent = title;
  const body = document.createElement('div');
  body.className = 'growth-fields';
  body.append(...nodes);
  box.append(head, body);
  return box;
}

/** 一排按钮。 */
function toolbar(buttons) {
  const box = document.createElement('div');
  box.className = 'toolbar';
  for (const b of buttons) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `dp-button${b.primary ? ' primary' : ''}${b.danger ? ' danger' : ''}`;
    btn.textContent = b.label;
    btn.dataset.act = b.act;
    box.appendChild(btn);
  }
  return box;
}

/**
 * 一份可勾选的清单（动作 / 主题 / 成就）。
 *
 * `items` 是 { id, label, note, checked }，勾选框的名字带 `name` 前缀，
 * 改数据时按名字收回勾选结果。
 */
function checklist(name, items, { empty = '没有可选项' } = {}) {
  const box = document.createElement('div');
  box.className = 'growth-checklist';
  if (!items.length) {
    const none = document.createElement('div');
    none.className = 'muted-text';
    none.textContent = empty;
    box.appendChild(none);
    return box;
  }
  for (const item of items) {
    const row = document.createElement('label');
    row.className = 'growth-check';
    const box2 = document.createElement('input');
    box2.type = 'checkbox';
    box2.checked = Boolean(item.checked);
    box2.dataset.name = name;
    box2.value = item.id;
    const text = document.createElement('span');
    text.textContent = item.label;
    row.append(box2, text);
    if (item.note) {
      const note = document.createElement('i');
      note.className = 'growth-note';
      note.textContent = item.note;
      row.appendChild(note);
    }
    box.appendChild(row);
  }
  return box;
}

/** 勾上的 id（按清单名字分组）。 */
function checkedIds(rootEl, name) {
  const out = [];
  for (const input of rootEl.querySelectorAll(`input[data-name="${name}"]`)) {
    if (input.checked) out.push(input.value);
  }
  return out;
}

/** 清单里出现过的全部 id。 */
function allIds(rootEl, name) {
  return [...rootEl.querySelectorAll(`input[data-name="${name}"]`)].map((i) => i.value);
}

/** 数字输入框的值。 */
function num(input) {
  const n = Number(input?.value);
  return Number.isFinite(n) ? n : 0;
}

/** 画一遍。 */
function paint() {
  if (!root) return;
  const next = view ? JSON.stringify(view) : '';
  if (next === sig) return;
  sig = next;
  root.replaceChildren();
  refs = {};

  if (!view) {
    const empty = document.createElement('div');
    empty.className = 'not-ready';
    empty.textContent = '成长系统未就绪';
    root.appendChild(empty);
    return;
  }

  // —— 等级与经验 ——
  refs.level = numberInput(view.level, 1);
  refs.exp = numberInput(view.exp, 0);
  refs.multiplier = numberInput(view.expMultiplier ?? 1, 1);
  const levelInfo = document.createElement('div');
  levelInfo.className = 'muted-text';
  levelInfo.textContent = `当前 Lv.${view.level} ｜ 本级还需 ${Math.max(0, view.need - (view.into || 0))} 经验 ｜ 下一级累计 ${view.nextExp}`;
  root.appendChild(
    card('等级与经验', [
      field('等级', refs.level),
      field('累计经验', refs.exp),
      field('经验倍数（1–50）', refs.multiplier),
      levelInfo,
      toolbar([
        { label: '设为该等级', act: 'level', primary: true },
        { label: '设为该经验', act: 'exp' },
        { label: '+100 经验', act: 'addExp' },
        { label: '保存倍数', act: 'multiplier' },
        { label: '×1', act: 'multiplier1' },
        { label: '×10', act: 'multiplier10' },
      ]),
    ]),
  );

  // —— 打卡 ——
  const c = view.checkin || {};
  refs.streak = numberInput(c.streak, 0);
  refs.total = numberInput(c.total, 0);
  refs.lastDate = textInput(c.lastDate || '');
  root.appendChild(
    card('打卡', [
      field('连续天数', refs.streak),
      field('累计天数', refs.total),
      field('最后打卡日期', refs.lastDate),
      toolbar([
        { label: '保存', act: 'checkin', primary: true },
        { label: '补一次今天的打卡', act: 'checkinToday' },
        { label: '清空打卡记录', act: 'checkinClear', danger: true },
      ]),
    ]),
  );

  // —— 答题 ——
  const q = view.quiz || {};
  refs.asked = numberInput(q.asked, 0);
  refs.answered = numberInput(q.answered, 0);
  refs.correct = numberInput(q.correct, 0);
  refs.quizStreak = numberInput(q.streak, 0);
  root.appendChild(
    card('答题', [
      field('出题数', refs.asked),
      field('已答', refs.answered),
      field('答对', refs.correct),
      field('当前连对', refs.quizStreak),
      toolbar([{ label: '保存', act: 'quiz', primary: true }]),
    ]),
  );

  // —— 陪伴 ——
  refs.runtimeMinutes = numberInput(Math.floor((view.runtimeMs || 0) / 60000), 0);
  refs.nightCount = numberInput(view.night?.count, 0);
  refs.themeDays = numberInput(view.theme?.days, 0);
  refs.themeId = textInput(view.theme?.id || '');
  root.appendChild(
    card('陪伴', [
      field('陪伴时长（分钟）', refs.runtimeMinutes),
      field('深夜在场次数', refs.nightCount),
      field('主题使用天数', refs.themeDays),
      field('当前主题', refs.themeId),
      toolbar([{ label: '保存', act: 'misc', primary: true }]),
    ]),
  );

  // —— 藏品解锁 ——
  const actions = (view.actions || []).map((a) => ({
    id: a.id,
    label: a.label,
    note: a.free ? 'Lv.1 待机' : `Lv.${a.level}`,
    checked: Boolean(a.unlocked),
  }));
  const themes = (view.themes || []).map((t) => ({
    id: t.id,
    label: t.label,
    note: `Lv.${t.level}`,
    checked: Boolean(t.unlocked),
  }));
  const badges = (view.achievements || []).map((a) => ({
    id: a.id,
    label: a.name,
    note: a.group,
    checked: Boolean(a.unlocked),
  }));

  const unlockBox = document.createElement('div');
  unlockBox.className = 'growth-unlocks';
  const actTitle = document.createElement('div');
  actTitle.className = 'growth-subtitle';
  actTitle.textContent = '动作';
  const themeTitle = document.createElement('div');
  themeTitle.className = 'growth-subtitle';
  themeTitle.textContent = '主题';
  const badgeTitle = document.createElement('div');
  badgeTitle.className = 'growth-subtitle';
  badgeTitle.textContent = '徽章';
  unlockBox.append(
    actTitle,
    checklist('actions', actions, { empty: '当前形象没有动作' }),
    themeTitle,
    checklist('themes', themes, { empty: '没有主题' }),
    badgeTitle,
    checklist('badges', badges, { empty: '没有徽章' }),
  );
  root.appendChild(
    card('藏品解锁', [
      unlockBox,
      toolbar([
        { label: '全部解锁', act: 'unlockAll' },
        { label: '全部锁定', act: 'lockAll' },
        { label: '按勾选应用', act: 'unlocks', primary: true },
      ]),
    ]),
  );

  // —— 重置 ——
  root.appendChild(
    card('重置', [
      toolbar([{ label: '清空成长数据', act: 'reset', danger: true }]),
    ]),
  );
}

/** 把勾选结果整理成补丁。 */
function unlockPatch(rootEl) {
  const actionIds = allIds(rootEl, 'actions');
  const themeIds = allIds(rootEl, 'themes');
  const badgeIds = allIds(rootEl, 'badges');
  const actions = checkedIds(rootEl, 'actions');
  const themes = checkedIds(rootEl, 'themes');
  const badges = checkedIds(rootEl, 'badges');
  return {
    unlockedActions: actions,
    lockedActions: actionIds.filter((id) => !actions.includes(id)),
    unlockedThemes: themes,
    lockedThemes: themeIds.filter((id) => !themes.includes(id)),
    achievements: badges,
  };
}

/** 改数据。 */
async function apply(patch) {
  if (!surface) return;
  const res = await surface.act('growth:apply', { patch });
  if (res?.growth) {
    view = res.growth;
    sig = '';
    paint();
  }
}

/** 点了一下。 */
async function onClick(e) {
  const btn = e.target.closest('[data-act]');
  if (!btn || !root) return;
  const act = btn.dataset.act;
  switch (act) {
    case 'level':
      await apply({ level: num(refs.level) });
      break;
    case 'exp':
      await apply({ exp: num(refs.exp) });
      break;
    case 'addExp':
      await apply({ addExp: 100 });
      break;
    case 'multiplier':
      await apply({ expMultiplier: num(refs.multiplier) });
      break;
    case 'multiplier1':
      await apply({ expMultiplier: 1 });
      break;
    case 'multiplier10':
      await apply({ expMultiplier: 10 });
      break;
    case 'checkin':
      await apply({
        checkin: {
          streak: num(refs.streak),
          total: num(refs.total),
          lastDate: refs.lastDate.value.trim(),
        },
      });
      break;
    case 'checkinToday':
      await apply({ checkin: { forceToday: true } });
      break;
    case 'checkinClear':
      await apply({
        checkin: { streak: 0, total: 0, lastDate: '', records: [] },
      });
      break;
    case 'quiz':
      await apply({
        quiz: {
          asked: num(refs.asked),
          answered: num(refs.answered),
          correct: num(refs.correct),
          streak: num(refs.quizStreak),
        },
      });
      break;
    case 'misc':
      await apply({
        runtimeMs: num(refs.runtimeMinutes) * 60000,
        night: { count: num(refs.nightCount) },
        theme: { id: refs.themeId.value.trim(), days: num(refs.themeDays) },
      });
      break;
    case 'unlocks':
      await apply(unlockPatch(root));
      break;
    case 'unlockAll':
    case 'lockAll': {
      const on = act === 'unlockAll';
      for (const input of root.querySelectorAll('.growth-checklist input[type="checkbox"]')) {
        input.checked = on;
      }
      await apply(unlockPatch(root));
      break;
    }
    case 'reset':
      if (!window.confirm('确定清空成长数据？等级、经验、打卡与解锁都会回到初始状态。')) return;
      if (!surface) return;
      const res = await surface.act('growth:reset');
      if (res?.growth) {
        view = res.growth;
        sig = '';
        paint();
      }
      break;
    default:
      break;
  }
}

/** 接上界面。 */
export function initGrowth(surfaceApi) {
  surface = surfaceApi;
  root = document.getElementById('growth');
  root?.addEventListener('click', (e) => void onClick(e));
}

/** 画一份新的成长数据。 */
export function renderGrowth(snap) {
  view = snap?.growth || null;
  paint();
}

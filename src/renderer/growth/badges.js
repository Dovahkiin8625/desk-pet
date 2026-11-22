/**
 * 24 枚徽章的画法。
 *
 * 一枚徽章 = 一个圆形章 + 章内一个符号。
 * 全部用 currentColor：解锁时是主题的强调色，没解锁时靠 CSS 变灰。
 * **不用 emoji、不用文字**——emoji 在不同系统上长得不一样，
 * 跟界面里其它线条图标摆在一起会跳。
 */

/** 徽章外框（章底 + 章圈 + 内圈）。 */
function frame(inner) {
  return (
    '<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" fill="none" ' +
    'stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round">' +
    '<circle cx="12" cy="12" r="10" fill="currentColor" opacity="0.14" stroke="none"/>' +
    '<circle cx="12" cy="12" r="10"/>' +
    '<circle cx="12" cy="12" r="8.3" stroke-width="0.7" opacity="0.45"/>' +
    `${inner}</svg>`
  );
}

/** 圆点。 */
function dot(x, y, r = 1) {
  return `<circle cx="${x}" cy="${y}" r="${r}" fill="currentColor" stroke="none"/>`;
}

/** 一颗五角星（cx/cy 为中心，r 为外接圆半径）。 */
function star(cx, cy, r) {
  const points = [];
  for (let i = 0; i < 10; i += 1) {
    const rad = i % 2 === 0 ? r : r * 0.42;
    const a = (Math.PI / 5) * i - Math.PI / 2;
    points.push(`${(cx + Math.cos(a) * rad).toFixed(2)},${(cy + Math.sin(a) * rad).toFixed(2)}`);
  }
  return `<path d="M${points.join('L')}Z" fill="currentColor" stroke="none"/>`;
}

/** 沿一条直线排开的圆点（n 个）。 */
function dotRow(n, y = 12, gap = 2.6, r = 1.1, x0 = 12 - ((n - 1) * gap) / 2) {
  return Array.from({ length: n }, (_, i) => dot(x0 + i * gap, y, r)).join('');
}

/** n 颗星排成一行。 */
function starRow(n, y = 12, gap = 5.2, r = 2.1, x0 = 12 - ((n - 1) * gap) / 2) {
  return Array.from({ length: n }, (_, i) => star(x0 + i * gap, y, r)).join('');
}

/** 对勾。 */
const CHECK = '<path d="M8.2 12.4l2.7 2.7 5-5.6" stroke-width="1.5"/>';

/** 说话气泡（答题类徽章的底子）。 */
const BUBBLE =
  '<path d="M7.6 9.2h8.8a1.4 1.4 0 0 1 1.4 1.4v4a1.4 1.4 0 0 1-1.4 1.4h-3.2l-2.8 2.2v-2.2H7.6a1.4 1.4 0 0 1-1.4-1.4v-4a1.4 1.4 0 0 1 1.4-1.4Z"/>';

/** 24 枚徽章：id 与共享层成就目录一一对应。 */
export const BADGE_SVG = Object.freeze({
  // 陪伴
  meet: frame(
    '<circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/>' +
      '<circle cx="12" cy="12" r="4.4" opacity="0.75"/>' +
      '<circle cx="12" cy="12" r="7" opacity="0.4"/>',
  ),
  hour1: frame(
    '<circle cx="12" cy="12" r="4.6"/><path d="M12 9.3V12l2.1 1.7" stroke-width="1.3"/>',
  ),
  day1: frame(
    '<circle cx="12" cy="12" r="3"/>' +
      '<path d="M12 5.4v1.6M12 17v1.6M5.4 12h1.6M17 12h1.6M7.2 7.2l1.1 1.1M15.7 15.7l1.1 1.1M16.8 7.2l-1.1 1.1M8.3 15.7l-1.1 1.1" stroke-width="1.1"/>',
  ),
  day7: frame(
    '<path d="M14.9 7.4a5.2 5.2 0 1 0 1.6 7.6A6.2 6.2 0 0 1 14.9 7.4Z"/>',
  ),
  day30: frame(
    '<rect x="7.4" y="8" width="9.2" height="8.6" rx="1.6"/>' +
      '<path d="M7.4 10.6h9.2M9.6 6.6v2M14.4 6.6v2" stroke-width="1.1"/>',
  ),
  night: frame(
    '<path d="M14.4 8.2a4.6 4.6 0 1 0 1.3 6.7A5.5 5.5 0 0 1 14.4 8.2Z"/>' +
      '<path d="M16.8 6.2l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6z" fill="currentColor" stroke="none"/>',
  ),
  // 签到
  streak3: frame(
    '<path d="M9 15.4v-2.6M12 15.4v-5.2M15 15.4V7.6" stroke-width="1.9"/>',
  ),
  streak7: frame('<path d="M7.4 15.8h3v-3h3v-3h3.2" stroke-width="1.4"/>'),
  streak30: frame(
    '<circle cx="12" cy="12" r="5" stroke-width="1.5" stroke-dasharray="9 22" transform="rotate(-90 12 12)"/>' +
      dot(12, 12, 1.3),
  ),
  check10: frame(CHECK),
  check50: frame(dotRow(5, 12, 3.4, 1.5)),
  // 答题
  quiz1: frame(BUBBLE + dotRow(3, 12, 2.4, 0.85)),
  quiz10: frame(BUBBLE + CHECK),
  quiz50: frame(
    '<circle cx="12" cy="12" r="5.4"/><circle cx="12" cy="12" r="2.6"/>' + dot(12, 12, 0.9),
  ),
  quiz100: frame(
    Array.from({ length: 16 }, (_, i) => {
      const x = 7.4 + (i % 4) * 3.1;
      const y = 7.4 + Math.floor(i / 4) * 3.1;
      return `<rect x="${x}" y="${y}" width="2.1" height="2.1" rx="0.5" stroke-width="0.9"/>`;
    }).join(''),
  ),
  rate80: frame(
    '<circle cx="12" cy="12" r="5.4" stroke-width="1.5" stroke-dasharray="27 34" transform="rotate(-90 12 12)"/>' +
      '<path d="M9.6 12.1l1.8 1.8 3.2-3.6" stroke-width="1.3"/>',
  ),
  // 等级
  lv5: frame(star(12, 12, 5)),
  lv10: frame(starRow(2, 12, 5.4, 2.3)),
  lv20: frame(starRow(3, 12, 4.6, 1.9)),
  lv30: frame(starRow(4, 12, 4, 1.7)),
  // 收集
  act10: frame(
    Array.from({ length: 10 }, (_, i) => {
      const x = 7.2 + (i % 5) * 2.4;
      const y = 9 + Math.floor(i / 5) * 3;
      return `<rect x="${x}" y="${y}" width="1.8" height="1.8" rx="0.4" stroke-width="0.9"/>`;
    }).join(''),
  ),
  act30: frame(
    '<path d="M8 15.4a4 4 0 0 1 4-4M12 15.4a4 4 0 0 1 4-4" opacity="0.6"/>' +
      '<path d="M10 15.4a2 2 0 0 1 2-2" stroke-width="1.3"/>',
  ),
  themes7: frame(
    '<circle cx="12" cy="12" r="5.4"/>' + dot(9.6, 10.4, 0.9) + dot(13.2, 9.8, 0.9) + dot(14.6, 13, 0.9),
  ),
  all24: frame(
    '<path d="M8.6 8.6h6.8v3a3.4 3.4 0 0 1-3.4 3.4A3.4 3.4 0 0 1 8.6 11.6Z"/>' +
      '<path d="M8.6 9.6H7.2a1.8 1.8 0 0 0 1.9 2.6M15.4 9.6h1.4a1.8 1.8 0 0 1-1.9 2.6" stroke-width="1.1"/>' +
      '<path d="M12 15v2.2M9.6 17.2h4.8" stroke-width="1.3"/>',
  ),
});

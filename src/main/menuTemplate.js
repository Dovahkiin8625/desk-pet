/**
 * 角色右键菜单 / 托盘菜单的模板。返回普通数组，便于单测。
 *
 * 两套菜单现在**是同一份**：「{人设名} 的小日子 · 动作」一组，
 * 「显示/隐藏 · 鼠标穿透」一组，再「设置 · 退出」。
 * （Miya 停靠在屏幕边缘外时，还会多出「取回 Miya」一项；
 * 调试模式开着时还会多出「调试控制台」一项。）
 *
 * 以前右键菜单里还有一个「小工具」子菜单（待办、提醒、番茄钟……）。
 * 那条路换成了**插件面板**（见 src/main/panel.js）：
 * 双击 Miya → 弹出搜索框 → 模糊搜索 → 回车打开插件界面。
 * 菜单放不下搜索框，也塞不下清单——插件面板才装得下。
 */

/**
 * 「动作」子菜单：按模型的动作组分组，组内逐个动作的菜单项。
 *
 * 只有一个动作的组直接铺成一项（如 Spine 的每个动画都自成一组，
 * 以及视频形象：每个动作自成一组），其余的组展开成二级子菜单。
 *
 * 单动作组的标签用动作自己的 label（视频形象的中文显示名），
 * 不是 group（那是动作的 key，英文的 "heart-1" 之类）。
 * 多动作组的上级仍用 group（Live2D 的动作组名 Idle / TapBody）。
 *
 * 视频形象会上报 category：此时按分类再分一层子菜单（分类 → 动作）。
 */
function buildMotionItem(actions) {
  const list = actions.listMotions?.() || [];
  const groups = Array.isArray(list)
    ? list.filter((g) => g && typeof g.group === 'string' && Array.isArray(g.motions))
    : [];
  // 未解锁的动作整组不出现（成长系统的门禁之一）。
  const unlocked = groups.filter((g) => actions.isActionUnlocked?.(g.group) !== false);
  const submenu = [];
  const hasCategory = unlocked.some((g) => typeof g.category === 'string' && g.category.trim());
  if (hasCategory) {
    const byCat = new Map();
    const catOrder = [];
    for (const g of unlocked) {
      const cat = typeof g.category === 'string' && g.category.trim() ? g.category.trim() : '其他';
      if (!byCat.has(cat)) {
        byCat.set(cat, []);
        catOrder.push(cat);
      }
      byCat.get(cat).push(g);
    }
    for (const cat of catOrder) {
      const items = [];
      for (const g of byCat.get(cat) || []) {
        const motions = g.motions.filter((m) => m && Number.isInteger(m.index));
        if (motions.length === 0) continue;
        if (motions.length === 1) {
          const only = motions[0];
          items.push({
            label: typeof only.label === 'string' && only.label ? only.label : g.group,
            click: () => actions.playMotion?.(g.group, only.index),
          });
        } else {
          items.push({
            label: g.group,
            submenu: motions.map((m) => ({
              label: typeof m.label === 'string' && m.label ? m.label : `动作 ${m.index + 1}`,
              click: () => actions.playMotion?.(g.group, m.index),
            })),
          });
        }
      }
      if (items.length > 0) submenu.push({ label: cat, submenu: items });
    }
  } else {
    for (const g of unlocked) {
      const motions = g.motions.filter((m) => m && Number.isInteger(m.index));
      if (motions.length === 0) continue;
      if (motions.length === 1) {
        const only = motions[0];
        submenu.push({
          label: typeof only.label === 'string' && only.label ? only.label : g.group,
          click: () => actions.playMotion?.(g.group, only.index),
        });
      } else {
        submenu.push({
          label: g.group,
          submenu: motions.map((m) => ({
            label: typeof m.label === 'string' && m.label ? m.label : `动作 ${m.index + 1}`,
            click: () => actions.playMotion?.(g.group, m.index),
          })),
        });
      }
    }
  }
  if (submenu.length === 0) {
    submenu.push({ label: '暂无可用动作', enabled: false });
  }
  return { label: '动作', submenu };
}

/** 基础菜单。托盘与右键都用它。 */
export function menuTemplate(actions) {
  const petName = actions.personaName?.() || 'Miya';
  const items = [];
  // 成长系统关着时没有进度可看，这一项也就没有意义。
  if (actions.isGrowthEnabled?.()) {
    items.push({ label: `${petName} 的小日子`, click: () => actions.openGrowth?.() });
  }
  items.push(buildMotionItem(actions));
  items.push({ type: 'separator' });
  items.push({ label: '显示 / 隐藏', click: () => actions.toggleVisible() });
  // 停靠（藏到屏幕边缘外）时才出现「取回{人设名}」。
  if (actions.isDocked?.()) {
    items.push({ label: `取回${petName}`, click: () => actions.retrievePet?.() });
  }
  items.push({
    label: '鼠标穿透',
    type: 'checkbox',
    checked: Boolean(actions.isClickThrough?.()),
    click: () => actions.toggleClickThrough?.(),
  });
  items.push({ type: 'separator' });
  items.push({ label: '设置…', click: () => actions.openSettings() });
  // 调试台：调试模式开着时才有这一项。
  //
  // 它**不在面板的搜索框里**：调试台是宿主的模块，不是插件，
  // 也不该混在插件清单里冒充一个功能。
  if (actions.isDebugMode?.()) {
    items.push({ label: '调试控制台…', click: () => actions.openDebugConsole?.() });
  }
  items.push({ type: 'separator' });
  items.push({ label: '退出', click: () => actions.quit() });
  return items;
}

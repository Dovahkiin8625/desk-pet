/**
 * 角色右键菜单 / 托盘菜单的模板。返回普通数组，便于单测。
 *
 * 两套菜单是同一份：「{人设名} 的小岛 · 动作」一组，
 * 「显示/隐藏 · 鼠标穿透」一组，再「设置 · 退出」。
 * （Miya 停靠在屏幕边缘外时，还会多出「取回 Miya」一项；
 * 调试模式开着时还会多出「调试控制台」一项。）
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
 * 视频形象会上报目录层 dirs：此时按目录一层层分菜单（一级 → 二级 → 动作）。
 */
function buildMotionItem(actions) {
  const list = actions.listMotions?.() || [];
  const groups = Array.isArray(list)
    ? list.filter((g) => g && typeof g.group === 'string' && Array.isArray(g.motions))
    : [];
  // 未解锁的动作整组不出现（成长系统的门禁之一）。
  const unlocked = groups.filter((g) => actions.isActionUnlocked?.(g.group) !== false);
  const root = { children: new Map(), items: [] };
  for (const g of unlocked) {
    const dirs = Array.isArray(g.dirs) ? g.dirs : [];
    let node = root;
    for (const dir of dirs) {
      const name = typeof dir?.name === 'string' ? dir.name.trim() : '';
      if (!name) continue;
      if (!node.children.has(name)) node.children.set(name, { name, children: new Map(), items: [] });
      node = node.children.get(name);
    }
    node.items.push(g);
  }
  const submenu = renderMotionNode(root, actions);
  if (submenu.length === 0) {
    submenu.push({ label: '暂无可用动作', enabled: false });
  }
  return { label: '动作', submenu };
}

/** 一个目录节点展开成菜单项：子目录在前，本层的动作在后。 */
function renderMotionNode(node, actions) {
  const items = [];
  for (const child of node.children.values()) {
    const sub = renderMotionNode(child, actions);
    if (sub.length === 0) continue;
    items.push({ label: child.name, submenu: sub });
  }
  for (const g of node.items) {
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
  return items;
}

/** 基础菜单。托盘与右键都用它。 */
export function menuTemplate(actions) {
  const petName = actions.personaName?.() || 'Miya';
  const items = [];
  // 成长系统关着时没有进度可看，这一项也就没有意义。
  if (actions.isGrowthEnabled?.()) {
    items.push({ label: `${petName} 的小岛`, click: () => actions.openGrowth?.() });
  }
  if(actions.openPetWardrobe) items.push({ id: 'pet-wardrobe', label: '桌宠换装…', click: actions.openPetWardrobe });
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

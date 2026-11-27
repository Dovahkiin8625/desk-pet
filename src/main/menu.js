import { Menu } from 'electron';
import { menuTemplate } from './menuTemplate.js';

/**
 * 右键菜单与托盘菜单用的是同一份模板（见 src/main/menuTemplate.js）。
 */
export function buildContextMenu(actions) {
  return Menu.buildFromTemplate(menuTemplate(actions));
}

export function buildTrayMenu(actions) {
  return Menu.buildFromTemplate(menuTemplate(actions));
}

/**
 * 系统监控小部件。
 *
 * 这是**插件自己的页面**：宿主只负责喂数据（每秒一次），
 * 画成什么样是插件自己的事。
 *
 * 用的是插件页面助手（bindSurface）：
 * 数据从 onTick 来，动作走 act，窗口控制走 surface.window。
 */

import { hydrateIcons } from '/src/renderer/ui/icons.js';
import { bindTheme } from '/src/renderer/ui/theme.js';
import { bindSurface } from '/src/renderer/ui/pluginPage.js';
import { formatNetworkShort } from '/src/shared/network.js';

// 页面里的占位图标换成真的 SVG（图标只有一份，见 src/shared/icons.js）。
hydrateIcons();

// 界面通道：小部件是插件的页面原样加载，通道就在自己身上。
const surface = bindSurface();

// 主题：跟着主进程推来的那一套变（小部件是独立窗口，得自己接）。
bindTheme(surface);

const cpuBar = document.getElementById('cpu-bar');
const cpuVal = document.getElementById('cpu-val');
const memBar = document.getElementById('mem-bar');
const memVal = document.getElementById('mem-val');
const gpuBar = document.getElementById('gpu-bar');
const gpuVal = document.getElementById('gpu-val');
const thermalEl = document.getElementById('thermal');
const vramEl = document.getElementById('vram');
const powerEl = document.getElementById('power');
const netEl = document.getElementById('net');

/** 把一个百分比画成进度条。 */
function setBar(bar, val, value) {
  // cpu 为 null 表示「还在采样」——这时不画，也不写 0%。
  // 报 0% 是在说谎。
  if (typeof value !== 'number') {
    bar.style.width = '0%';
    return false;
  }
  bar.style.width = `${Math.max(0, Math.min(100, value))}%`;
  return value >= 85;
}

/** 显存：多少用了、多少总共。 */
function vramText(gpu) {
  if (!gpu || typeof gpu.memUsed !== 'number' || typeof gpu.memTotal !== 'number') return '';
  const gb = (mb) => `${(mb / 1024).toFixed(1)}G`;
  return `显存 ${gb(gpu.memUsed)}/${gb(gpu.memTotal)}`;
}

/** 画一次数据。 */
function render(data) {
  if (!data) return;
  const cpuHot = setBar(cpuBar, cpuVal, data.cpu);
  const memHot = setBar(memBar, memVal, data.memory);
  cpuVal.textContent = typeof data.cpu === 'number' ? `${data.cpu}%` : '…';
  memVal.textContent = typeof data.memory === 'number' ? `${data.memory}%` : '…';
  cpuBar.parentElement.classList.toggle('hot', cpuHot);
  memBar.parentElement.classList.toggle('hot', memHot);

  // GPU 采不到（这台机器没有可读的那块卡）就说不知道，不写 0%。
  const gpu = data.gpu || null;
  const gpuUtil = gpu && typeof gpu.util === 'number' ? gpu.util : null;
  const gpuHot = setBar(gpuBar, gpuVal, gpuUtil);
  gpuVal.textContent = gpuUtil === null ? '—' : `${gpuUtil}%`;
  gpuBar.parentElement.classList.toggle('hot', gpuHot);
  vramEl.textContent = vramText(gpu);

  thermalEl.textContent = `温度 ${data.thermalText || '未知'}`;
  powerEl.textContent = data.onBattery === true ? '电池' : data.onBattery === false ? '已接电' : '';

  netEl.textContent = formatNetworkShort(data.network) || '—';
}

// 宿主每秒推一次；打开时还会先给一份。
surface.onTick(render);
surface.onData(render);
void surface.data().then(render);

document.getElementById('expand').addEventListener('click', () => {
  // 变回独立窗口：切形态会重建窗口，这一页马上就死了。
  surface.window.setMode('window');
});

document.getElementById('close').addEventListener('click', () => {
  surface.window.close();
});

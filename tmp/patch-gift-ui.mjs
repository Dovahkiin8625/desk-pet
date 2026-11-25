// 往成长页里加「礼物」的样式与卡片。
import { readFile, writeFile } from 'node:fs/promises';

const P = 'src/renderer/growth/index.html';

const CSS = `    /* ---- 礼物 ---- */
    .gift-list { display: flex; flex-direction: column; gap: 8px; }
    .gift-item {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 8px;
      background: var(--dp-surface);
      border: 1px solid var(--dp-border-soft);
      border-radius: var(--dp-radius);
      cursor: pointer;
    }
    .gift-item:hover { background: var(--dp-surface-hover); }
    .gift-thumb {
      width: 76px;
      height: 51px;
      flex: none;
      border-radius: var(--dp-radius-sm);
      overflow: hidden;
      background: var(--dp-surface-2);
    }
    .gift-thumb img { width: 100%; height: 100%; object-fit: cover; }
    .gift-body { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
    .gift-name { font-size: 13px; color: var(--dp-text); }
    .gift-when { font-size: 11px; color: var(--dp-text-faint); }

    /* ---- 礼物卡片：Miya 送礼的那一段 ---- */
    #gift-modal {
      position: fixed;
      inset: 0;
      z-index: 55;
      display: flex;
      align-items: center;
      justify-content: center;
      background: rgba(0, 0, 0, 0.5);
    }
    #gift-modal[hidden] { display: none; }
    .gift-card {
      position: relative;
      width: min(420px, 88%);
      border-radius: var(--dp-radius-lg);
      overflow: hidden;
      background: var(--dp-surface);
      box-shadow: 0 12px 40px rgba(0, 0, 0, 0.4);
    }
    #gift-video {
      display: block;
      width: 100%;
      aspect-ratio: 3 / 2;
      background: var(--dp-surface-2);
    }
    .gift-card-body {
      padding: 10px 14px 12px;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    #gift-title { margin: 0; font-size: 14px; color: var(--dp-text); }
    #gift-line { font-size: 13px; color: var(--dp-text-soft); }
    #gift-close {
      position: absolute;
      top: 8px;
      right: 8px;
      width: 24px;
      height: 24px;
      border: none;
      border-radius: 50%;
      background: rgba(0, 0, 0, 0.35);
      color: #fff;
      font-size: 16px;
      line-height: 1;
      cursor: pointer;
    }
    #gift-close:hover { background: rgba(0, 0, 0, 0.55); }

`;

const MARKUP = `    <div id="gift-modal" hidden>
      <div class="gift-card">
        <video id="gift-video" controls playsinline></video>
        <button id="gift-close" type="button" title="关闭">×</button>
        <div class="gift-card-body">
          <p id="gift-title"></p>
          <div id="gift-line"></div>
        </div>
      </div>
    </div>
`;

let html = await readFile(P, 'utf8');
if (html.includes('#gift-modal')) {
  console.log('已经有了，跳过');
  process.exit(0);
}
const cssAnchor = '    /* ---- 家：场景视频 ---- */';
if (!html.includes(cssAnchor)) throw new Error('没找到 CSS 锚点');
html = html.replace(cssAnchor, CSS + cssAnchor);
const markupAnchor = '  </div>\n  <script type="module" src="/src/renderer/growth/main.js"></script>';
if (!html.includes(markupAnchor)) throw new Error('没找到标记锚点');
html = html.replace(markupAnchor, `${MARKUP}${markupAnchor}`);
await writeFile(P, html);
console.log('礼物界面加好了');

import { test, expect } from '@playwright/test';
import { _electron as electron } from 'playwright';
import { readFile, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { listOutfitDirs } from '../../src/shared/outfits.js';

const readJson = async (rel) => JSON.parse(await readFile(join(process.cwd(), rel), 'utf8'));

// 候选配置只留本机：本机没有就用种子文件那份。
const CAND_FILE = join('.assets', 'models', 'outfit-candidates.json');
const CAND_SEED = join('scripts', 'assets', 'models', 'outfit-candidates.json');
// 服装表不在模型级清单里了：数服装目录。
const outfitCount = async () =>
  (await listOutfitDirs(join(process.cwd(), 'assets', 'models', 'miya'))).length;

const readCandidates = async () => {
  try {
    return await readJson(CAND_FILE);
  } catch {
    return await readJson(CAND_SEED);
  }
};

// 模型管理工具（assets-tools）冒烟：窗口起得来，三个页签都有东西。
test('模型管理工具：窗口起得来，候选图、动作、服装都列得出来', async () => {
  const manifest = await readJson(join('assets', 'models', 'miya', 'avatar.json'));
  const candidates = await readCandidates();

  const app = await electron.launch({ args: [join(process.cwd(), 'assets-tools', 'main.mjs')] });
  const win = await app.firstWindow();
  const errors = [];
  win.on('pageerror', (err) => errors.push(String(err)));
  await win.waitForSelector('#cand-list .card');

  // 侧栏的概览：服装数、动作数、类目数。
  const note = await win.textContent('#side-note');
  expect(note).toContain(`${await outfitCount()} 套服装`);
  expect(note).toContain(`${manifest.clips.length} 个动作`);

  // 服装候选图：一张卡片一个候选。
  expect(await win.locator('#cand-list .card').count()).toBe(candidates.candidates.length);
  await win.locator('#cand-list .card').first().click();
  // 候选的详情没有页签：上面是表单，下面直接平铺生成记录。
  await expect(win.locator('#cand-detail .sect h3')).toHaveText('生成记录');

  // 通用提示词就是带占位符的模板：候选图的洞是 {clothes}。
  // 模板在页面顶上的「修改提示词模板」里改，中英文两栏。
  await win.click('#cand-template');
  await expect(win.locator('.modal-body textarea')).toHaveCount(2);
  expect(await win.locator('.modal-body textarea').first().inputValue()).toContain('{clothes}');
  await win.click('.modal-head .icon-btn');

  // 动作管理：动作是模板，卡片按类目分组。
  await win.click('.tab[data-view="clips"]');
  await expect(win.locator('#view-clips')).toBeVisible();
  expect(await win.locator('#clip-list .card').count()).toBe(manifest.clips.length);
  // 会播原声的动作，卡片右下角带一个小喇叭。
  expect(await win.locator('#clip-list .card .sound-mark').count()).toBe(
    manifest.clips.filter((c) => c.sound === true).length,
  );
  await win.locator('#clip-list .card').first().click();
  expect(await win.locator('#clip-detail .tabs button').allTextContents()).toEqual(['编辑提示词', '原视频']);

  // 动作片的通用提示词同样是模板：洞是 {action} {sound}。
  await win.click('#clip-template');
  await expect(win.locator('.modal-body textarea')).toHaveCount(2);
  expect(await win.locator('.modal-body textarea').first().inputValue()).toContain('{action}');
  await win.click('.modal-head .icon-btn');

  // 服装管理：每套服装都能选，动作按类目分组展示。
  await win.click('.tab[data-view="outfits"]');
  await expect(win.locator('#view-outfits')).toBeVisible();
  expect(await win.locator('#outfit-pick option').count()).toBe(await outfitCount());
  expect(await win.locator('#outfit-list .card').count()).toBe(manifest.clips.length);
  expect(await win.locator('#outfit-list .card .sound-mark').count()).toBe(
    manifest.clips.filter((c) => c.sound === true).length,
  );

  // 服装基本信息在弹窗里改，右侧直接摊开这一条动作的完整提示词。
  await win.locator('#outfit-list .card').first().click();
  await expect(win.locator('#outfit-detail textarea')).toBeVisible();
  await win.click('#outfit-edit');
  await expect(win.locator('.modal-panel')).toBeVisible();
  expect(await win.locator('.modal-head h3').textContent()).toContain('编辑服装');
  await win.click('.modal-head .icon-btn');
  await expect(win.locator('.modal-panel')).toHaveCount(0);

  expect(errors).toEqual([]);
  await app.close();
});

// 底下那块面板：任务页是任务列表，日志页是日志。
test('模型管理工具：底下分任务与日志两页，任务页能清理', async () => {
  // 单独一份数据目录：任务历史是上一轮留下的，这条用例要的是空列表。
  const userData = await mkdtemp(join(tmpdir(), 'miya-tools-'));
  const app = await electron.launch({
    args: [join(process.cwd(), 'assets-tools', 'main.mjs')],
    env: { ...process.env, MIYA_TOOLS_USER_DATA: userData },
  });
  const win = await app.firstWindow();
  const errors = [];
  win.on('pageerror', (err) => errors.push(String(err)));
  await win.waitForSelector('#cand-list .card');

  const tabs = (await win.locator('.status-tab').allTextContents()).map((t) => t.trim());
  expect(tabs).toEqual(['任务', '日志']);
  await expect(win.locator('#panel-tasks')).toBeVisible();
  await expect(win.locator('#panel-logs')).toBeHidden();

  // 任务页：还没提交任务，列表是空的，清理与全部取消都没得用。
  await expect(win.locator('#job-list .empty')).toHaveText('还没有任务');
  await expect(win.locator('#jobs-clear')).toBeDisabled();
  await expect(win.locator('#jobs-cancel-all')).toBeDisabled();

  // 日志页：日志在这里，按钮也跟着换。
  await win.click('.status-tab[data-panel="logs"]');
  await expect(win.locator('#panel-logs')).toBeVisible();
  await expect(win.locator('#panel-tasks')).toBeHidden();
  await expect(win.locator('#logs-actions')).toBeVisible();
  await expect(win.locator('#tasks-actions')).toBeHidden();

  // 面板能收起来：只剩一条标题栏。
  await win.click('#status-toggle');
  await expect(win.locator('#status')).toHaveClass(/is-collapsed/);
  await expect(win.locator('#panel-logs')).toBeHidden();
  await win.click('#status-toggle');
  await expect(win.locator('#status')).not.toHaveClass(/is-collapsed/);
  await expect(win.locator('#panel-logs')).toBeVisible();

  // 任务管理的接口都在：不存在的任务取消不掉，清理也不报错。
  const probe = await win.evaluate(async () => ({
    jobs: await window.tool.jobs(),
    cancelled: await window.tool.cancelJob('不存在的任务'),
    cancelAll: await window.tool.cancelAllJobs(),
    cleared: await window.tool.clearJobs(),
  }));
  expect(Array.isArray(probe.jobs)).toBe(true);
  expect(probe.cancelled).toBe(false);
  expect(probe.cancelAll).toBe(0);
  expect(probe.cleared).toBeUndefined();

  expect(errors).toEqual([]);
  await app.close();
  await rm(userData, { recursive: true, force: true });
});

// 主进程把任务状态发过来，任务行要显示成「进行中」，不能一直停在「排队中」。
test('模型管理工具：任务跑起来时显示进行中，还带着进度', async () => {
  const app = await electron.launch({ args: [join(process.cwd(), 'assets-tools', 'main.mjs')] });
  const win = await app.firstWindow();
  const errors = [];
  win.on('pageerror', (err) => errors.push(String(err)));
  await win.waitForSelector('#cand-list .card');

  await app.evaluate(({ BrowserWindow }) => {
    const job = {
      id: 'j1',
      label: '候选图 甜心裙',
      kind: 'candidate',
      status: 'running',
      index: 1,
      total: 3,
      error: '',
      elapsed: 0,
      startedAt: Date.now(),
      progress: { label: 'KSampler', completed: 5, total: 25 },
      result: null,
    };
    BrowserWindow.getAllWindows()[0].webContents.send('job:update', { kind: 'running', job, jobs: [job] });
  });

  const row = win.locator('#job-list .job-row');
  await expect(row).toHaveCount(1);
  await expect(row).toHaveClass(/s-running/);
  await expect(row.locator('.pill')).toHaveText('进行中');
  await expect(row.locator('.job-note')).toHaveText('KSampler 5/25');
  await expect(row.locator('.job-bar')).toBeVisible();
  await expect(win.locator('#tasks-badge')).toHaveText('1');

  // 表头与四列信息：开始时间、运行时长、预计时长。
  expect(await win.locator('.job-cols-head span').allTextContents()).toEqual(
    ['任务', '状态', '开始时间', '运行时长', '预计时长', ''],
  );
  await expect(row.locator('.job-start')).toHaveText(/\d\d:\d\d:\d\d/);
  await expect(row.locator('.job-elapsed')).toHaveText(/\d\d:\d\d/);
  // 还没有同类任务跑完过，估不出来。
  await expect(row.locator('.job-est')).toHaveText('—');

  // 跑完之后就有估时了：同一类任务的平均耗时。
  await app.evaluate(({ BrowserWindow }) => {
    const job = {
      id: 'j1',
      label: '候选图 甜心裙',
      kind: 'candidate',
      status: 'done',
      index: 1,
      total: 3,
      error: '',
      elapsed: 214000,
      startedAt: Date.now() - 214000,
      progress: null,
      result: null,
    };
    BrowserWindow.getAllWindows()[0].webContents.send('job:update', { kind: 'done', job, jobs: [job] });
  });
  await expect(row.locator('.job-est')).toHaveText('约 03:34');
  await expect(row.locator('.job-elapsed')).toHaveText('03:34');

  // 这次变化也进日志页。
  await win.click('.status-tab[data-panel="logs"]');
  await expect(win.locator('#status-log .log-line').first()).toContainText('候选图 甜心裙');

  expect(errors).toEqual([]);
  await app.close();
});

// 任务历史落盘：关掉工具再打开，之前的任务还在。
test('模型管理工具：关掉再打开，任务还在', async () => {
  const userData = await mkdtemp(join(tmpdir(), 'miya-tools-'));
  const env = { ...process.env, MIYA_TOOLS_USER_DATA: userData };

  // 上一次留下的任务：完成了的、没跑完的各一条。
  await writeFile(
    join(userData, 'jobs.json'),
    JSON.stringify([
      {
        id: 'j-done',
        label: '候选图 甜心裙',
        kind: 'candidate',
        target: { view: 'candidates', id: 'x' },
        status: 'done',
        index: 1,
        total: 1,
        error: '',
        elapsed: 42000,
        startedAt: Date.now(),
        progress: null,
        result: null,
      },
      {
        id: 'j-running',
        label: '候选图 黑裙',
        kind: 'candidate',
        target: null,
        status: 'running',
        index: 1,
        total: 1,
        error: '',
        elapsed: 1000,
        startedAt: Date.now(),
        progress: null,
        result: null,
      },
    ]),
    'utf8',
  );

  const app = await electron.launch({
    args: [join(process.cwd(), 'assets-tools', 'main.mjs')],
    env,
  });
  const win = await app.firstWindow();
  await win.waitForSelector('#cand-list .card');
  await expect(win.locator('#job-list .job-row')).toHaveCount(2);
  // 跑完的还在跑着：恢复不了，算作已取消。
  await expect(win.locator('#job-list .job-row').nth(0).locator('.pill')).toHaveText('完成');
  await expect(win.locator('#job-list .job-row').nth(1).locator('.pill')).toHaveText('已取消');
  await app.close();

  await rm(userData, { recursive: true, force: true });
});

// 双击任务：跳到它对应的地方，并选中那张卡片。
test('模型管理工具：双击任务跳到对应的卡片', async () => {
  const candidates = await readCandidates();
  const target = candidates.candidates[1];

  const app = await electron.launch({ args: [join(process.cwd(), 'assets-tools', 'main.mjs')] });
  const win = await app.firstWindow();
  const errors = [];
  win.on('pageerror', (err) => errors.push(String(err)));
  await win.waitForSelector('#cand-list .card');

  await app.evaluate(({ BrowserWindow }, payload) => {
    const job = {
      id: 'j1',
      label: `候选图 ${payload.name}`,
      kind: 'candidate',
      target: { view: 'candidates', id: payload.id },
      status: 'done',
      index: 1,
      total: 1,
      error: '',
      elapsed: 5000,
      startedAt: Date.now(),
      progress: null,
      result: null,
    };
    BrowserWindow.getAllWindows()[0].webContents.send('job:update', { kind: 'done', job, jobs: [job] });
  }, { id: target.id, name: target.name });

  // 先切到别的地方去，双击之后要跳回来。
  await win.click('.tab[data-view="clips"]');
  await expect(win.locator('#view-clips')).toBeVisible();

  await win.locator('#job-list .job-row').first().dblclick();

  await expect(win.locator('#view-candidates')).toBeVisible();
  await expect(win.locator('#cand-list .card.is-sel')).toHaveCount(1);
  await expect(win.locator('#cand-detail .sect h3')).toHaveText('生成记录');

  expect(errors).toEqual([]);
  await app.close();
});

// 侧栏与底下那块面板都能拖着改大小。
test('模型管理工具：侧栏与任务面板能拖着改大小', async () => {
  const app = await electron.launch({ args: [join(process.cwd(), 'assets-tools', 'main.mjs')] });
  const win = await app.firstWindow();
  await win.waitForSelector('#cand-list .card');

  const side = await win.locator('.side').boundingBox();
  await win.mouse.move(side.x + side.width - 1, side.y + 200);
  await win.mouse.down();
  await win.mouse.move(side.x + side.width + 120, side.y + 200, { steps: 8 });
  await win.mouse.up();
  const wider = await win.locator('.side').boundingBox();
  expect(wider.width).toBeGreaterThan(side.width + 80);

  const status = await win.locator('#status').boundingBox();
  await win.mouse.move(status.x + 300, status.y + 1);
  await win.mouse.down();
  await win.mouse.move(status.x + 300, status.y - 100, { steps: 8 });
  await win.mouse.up();
  const taller = await win.locator('#status').boundingBox();
  expect(taller.height).toBeGreaterThan(status.height + 60);

  // 双击那条边就还原了。
  await win.locator('#side-resize').dblclick();
  await win.locator('#status-resize').dblclick();
  expect((await win.locator('.side').boundingBox()).width).toBeCloseTo(176, 0);
  expect((await win.locator('#status').boundingBox()).height).toBeCloseTo(208, 0);

  await app.close();
});

// 右边那块详情面板也能拖着改大小。
test('模型管理工具：右侧详情面板能拖着改大小', async () => {
  const app = await electron.launch({ args: [join(process.cwd(), 'assets-tools', 'main.mjs')] });
  const win = await app.firstWindow();
  await win.waitForSelector('#cand-list .card');

  const before = (await win.locator('#cand-detail').boundingBox()).width;
  const handle = await win.locator('#candidates-resize').boundingBox();
  await win.mouse.move(handle.x + handle.width / 2, handle.y + 200);
  await win.mouse.down();
  await win.mouse.move(handle.x - 120, handle.y + 200, { steps: 8 });
  await win.mouse.up();
  const after = (await win.locator('#cand-detail').boundingBox()).width;
  expect(after).toBeGreaterThan(before + 80);

  // 双击那条边就还原了。
  await win.locator('#candidates-resize').dblclick();
  expect((await win.locator('#cand-detail').boundingBox()).width).toBeCloseTo(before, 0);

  await app.close();
});

// 卡片右下角：这张卡下面生成了多少素材。
test('模型管理工具：卡片右下角显示素材数量', async () => {
  const app = await electron.launch({ args: [join(process.cwd(), 'assets-tools', 'main.mjs')] });
  const win = await app.firstWindow();
  await win.waitForSelector('#cand-list .card');

  // 候选图：右下角一个图片图标加一个数字。
  const corner = win.locator('#cand-list .card .card-corner').first();
  await expect(corner.locator('.dp-icon[data-icon="image"]')).toHaveCount(1);
  expect(await corner.locator('span').first().innerText()).toMatch(/^\d+$/);

  // 动作与服装的卡片右下角是原片数量。
  await win.click('.tab[data-view="clips"]');
  await win.waitForSelector('#clip-list .card');
  await expect(win.locator('#clip-list .card .card-corner .dp-icon[data-icon="video"]').first()).toBeVisible();

  await win.click('.tab[data-view="outfits"]');
  await win.waitForSelector('#outfit-list .card');
  await expect(win.locator('#outfit-list .card .card-corner .dp-icon[data-icon="video"]').first()).toBeVisible();

  await app.close();
});

// 服装管理页的类目筛选与批量按钮不跟着列表滚。
test('模型管理工具：服装管理页的筛选栏不随列表滚动', async () => {
  const app = await electron.launch({ args: [join(process.cwd(), 'assets-tools', 'main.mjs')] });
  const win = await app.firstWindow();
  await win.waitForSelector('#cand-list .card');
  await win.click('.tab[data-view="outfits"]');
  await win.waitForSelector('#outfit-list .card');

  const tools = await win.locator('#outfit-tools').boundingBox();
  await win.locator('#outfit-list').evaluate((node) => { node.scrollTop = 400; });
  await win.waitForTimeout(200);
  const after = await win.locator('#outfit-tools').boundingBox();
  expect(after.y).toBeCloseTo(tools.y, 0);
  await expect(win.locator('#outfit-tools .batch-bar')).toBeVisible();

  await app.close();
});

// 类目筛选是个多选下拉：勾掉一类，就只剩别的类目。
test('模型管理工具：类目多选下拉能筛掉一类动作', async () => {
  const app = await electron.launch({ args: [join(process.cwd(), 'assets-tools', 'main.mjs')] });
  const win = await app.firstWindow();
  const errors = [];
  win.on('pageerror', (err) => errors.push(String(err)));
  await win.waitForSelector('#cand-list .card');
  await win.click('.tab[data-view="outfits"]');
  await win.waitForSelector('#outfit-list .card');

  const total = await win.locator('#outfit-list .card').count();
  await win.click('#outfit-cats-toggle');
  await expect(win.locator('#outfit-cats-menu .multi-item').first()).toBeVisible();
  await win.locator('#outfit-cats-menu .multi-item input').first().uncheck();
  await win.waitForTimeout(200);

  expect(await win.locator('#outfit-list .card').count()).toBeLessThan(total);
  await expect(win.locator('#outfit-cats-toggle')).toHaveText(/类目：/);

  expect(errors).toEqual([]);
  await app.close();
});

// 提示词版本：点那个小图标看，弹窗里能看能删。
test('模型管理工具：提示词版本在小图标里', async () => {
  const app = await electron.launch({ args: [join(process.cwd(), 'assets-tools', 'main.mjs')] });
  const win = await app.firstWindow();
  await win.waitForSelector('#cand-list .card');
  await win.locator('#cand-list .card').first().click();

  await win.locator('#cand-detail .field-head .icon-btn[title="提示词版本"]').click();
  await expect(win.locator('.modal-panel')).toBeVisible();
  expect(await win.locator('.modal-head h3').textContent()).toContain('提示词版本');
  await win.click('.modal-head .icon-btn');
  await expect(win.locator('.modal-panel')).toHaveCount(0);

  await app.close();
});

// 明暗可以切，配色也能换。
test('模型管理工具：明暗与配色可以切换', async () => {
  const app = await electron.launch({ args: [join(process.cwd(), 'assets-tools', 'main.mjs')] });
  const win = await app.firstWindow();
  await win.waitForSelector('#cand-list .card');

  expect(await win.locator('#theme-pick option').count()).toBeGreaterThan(1);
  await win.click('#scheme-toggle button[data-scheme="light"]');
  await expect(win.locator('html')).toHaveAttribute('data-scheme', 'light');

  const other = await win.locator('#theme-pick option').nth(1).getAttribute('value');
  await win.selectOption('#theme-pick', other);
  await expect(win.locator('html')).toHaveAttribute('data-theme', other);

  await app.close();
});

// 服装 id 撞上了：话就写在弹窗里，清单里原来那套不动。
test('模型管理工具：服装 id 重复时在弹窗里报错', async () => {
  const manifestPath = join(process.cwd(), 'assets', 'models', 'miya', 'avatar.json');
  const before = await readFile(manifestPath, 'utf8');

  const app = await electron.launch({ args: [join(process.cwd(), 'assets-tools', 'main.mjs')] });
  const win = await app.firstWindow();
  await win.waitForSelector('#cand-list .card');
  await win.click('.tab[data-view="outfits"]');
  await win.click('#outfit-add');
  await expect(win.locator('.modal-panel')).toBeVisible();

  const id = (await listOutfitDirs(join(process.cwd(), 'assets', 'models', 'miya')))[0].id;
  await win.locator('.modal-body input').first().fill(id);
  await win.click('.modal-body .row-actions button.primary');

  // 错话在按钮上面那一行，不在底下的日志里。
  await expect(win.locator('.modal-body .form-err')).toHaveText(`已经有 id 为 ${id} 的服装了`);
  await expect(win.locator('.modal-panel')).toBeVisible();

  expect(await readFile(manifestPath, 'utf8')).toBe(before);
  await app.close();
});

// 提示词改了不落盘，切走之前问一句。
test('模型管理工具：提示词改了不点保存不落盘，切走时问一句', async () => {
  const candPath = join(process.cwd(), '.assets', 'models', 'outfit-candidates.json');

  const app = await electron.launch({ args: [join(process.cwd(), 'assets-tools', 'main.mjs')] });
  const win = await app.firstWindow();
  const dialogs = [];
  win.on('dialog', (d) => {
    dialogs.push(d.message());
    d.accept();
  });
  await win.waitForSelector('#cand-list .card');
  const before = await readFile(candPath, 'utf8');

  // 选第一条候选，在提示词页签里改名字。
  await win.locator('#cand-list .card').first().click();
  const nameInput = win.locator('#cand-detail input').first();
  await nameInput.fill('没保存的名字');
  await nameInput.blur();
  await win.waitForTimeout(200);

  // 没点保存，文件就不该被动。
  expect(await readFile(candPath, 'utf8')).toBe(before);

  // 切页签要问一句。
  await win.click('.tab[data-view="clips"]');
  expect(dialogs.length).toBeGreaterThan(0);
  expect(dialogs[0]).toContain('未保存的更改');

  await app.close();
});

// 没改过东西就不该问，切走时只问正在离开的那一张。
test('模型管理工具：没改过的卡片切走不提示，改过的那张才提示', async () => {
  const app = await electron.launch({ args: [join(process.cwd(), 'assets-tools', 'main.mjs')] });
  const win = await app.firstWindow();
  const dialogs = [];
  win.on('dialog', (d) => {
    dialogs.push(d.message());
    d.accept();
  });
  await win.waitForSelector('#cand-list .card');

  // 什么都没改，切换卡片不该有提示。
  await win.locator('#cand-list .card').first().click();
  await win.locator('#cand-list .card').nth(1).click();
  await win.locator('#cand-list .card').nth(2).click();
  expect(dialogs).toEqual([]);

  // 改第一条的名字，再切走就该问一句。
  await win.locator('#cand-list .card').first().click();
  const nameInput = win.locator('#cand-detail input').first();
  await nameInput.fill('没保存的名字');
  await nameInput.blur();
  await win.waitForTimeout(200);

  await win.locator('#cand-list .card').nth(1).click();
  expect(dialogs.length).toBe(1);
  expect(dialogs[0]).toContain('未保存的更改');

  // 已经离开这条候选，往后切别的候选就不该再提它。
  dialogs.length = 0;
  await win.locator('#cand-list .card').nth(2).click();
  expect(dialogs).toEqual([]);

  await app.close();
});

// 确认切走就等于把改动丢了：切回来看到的是保存时的样子。
test('模型管理工具：确认切走后改动丢掉，切回来是保存时的样子', async () => {
  const app = await electron.launch({ args: [join(process.cwd(), 'assets-tools', 'main.mjs')] });
  const win = await app.firstWindow();
  const dialogs = [];
  win.on('dialog', (d) => {
    dialogs.push(d.message());
    d.accept();
  });
  await win.waitForSelector('#cand-list .card');

  // 候选：改名字，切走，再切回来。
  await win.locator('#cand-list .card').first().click();
  const nameInput = win.locator('#cand-detail input').first();
  const savedName = await nameInput.inputValue();
  await nameInput.fill('没保存的名字');
  await nameInput.blur();
  await win.waitForTimeout(200);

  await win.locator('#cand-list .card').nth(1).click();
  expect(dialogs.length).toBe(1);

  await win.locator('#cand-list .card').first().click();
  expect(await win.locator('#cand-detail input').first().inputValue()).toBe(savedName);

  // 服装管理：改完整提示词，切走，再切回来。
  dialogs.length = 0;
  await win.click('.tab[data-view="outfits"]');
  await win.waitForSelector('#outfit-list .card');
  const picked = win.locator('#outfit-list .card').first();
  await picked.click();
  const prompt = win.locator('#outfit-detail textarea');
  await expect(prompt).toBeVisible();
  const savedPrompt = await prompt.inputValue();
  await prompt.fill('没保存的完整提示词');
  await prompt.blur();
  await win.waitForTimeout(200);

  await win.locator('#outfit-list .card').nth(1).click();
  expect(dialogs.length).toBe(1);

  await win.locator('#outfit-list .card').first().click();
  expect(await win.locator('#outfit-detail textarea').inputValue()).toBe(savedPrompt);

  // 种子也是草稿：切走之后要回到保存时的样子。
  dialogs.length = 0;
  const seedInput = win.locator('#outfit-detail .seed-row input');
  const savedSeed = await seedInput.inputValue();
  await seedInput.fill('4242');
  await seedInput.blur();
  await win.waitForTimeout(200);

  await win.locator('#outfit-list .card').nth(1).click();
  expect(dialogs.length).toBe(1);

  await win.locator('#outfit-list .card').first().click();
  expect(await win.locator('#outfit-detail .seed-row input').inputValue()).toBe(savedSeed);

  // 切页签也算切走：丢掉的改动不能留在面板里。
  dialogs.length = 0;
  await win.locator('#outfit-detail textarea').fill('切页签前改的提示词');
  await win.locator('#outfit-detail textarea').blur();
  await win.waitForTimeout(200);
  await win.click('.tab[data-view="clips"]');
  expect(dialogs.length).toBe(1);
  await win.click('.tab[data-view="outfits"]');
  expect(await win.locator('#outfit-detail textarea').inputValue()).toBe(savedPrompt);

  // 动作管理：改动作提示词，切走，再切回来。
  dialogs.length = 0;
  await win.click('.tab[data-view="clips"]');
  await win.locator('#clip-list .card').first().click();
  const actionBox = win.locator('#clip-detail textarea').first();
  await expect(actionBox).toBeVisible();
  const savedAction = await actionBox.inputValue();
  await actionBox.fill('没保存的动作提示词');
  await actionBox.blur();
  await win.waitForTimeout(200);

  await win.locator('#clip-list .card').nth(1).click();
  expect(dialogs.length).toBe(1);

  await win.locator('#clip-list .card').first().click();
  expect(await win.locator('#clip-detail textarea').first().inputValue()).toBe(savedAction);

  await app.close();
});

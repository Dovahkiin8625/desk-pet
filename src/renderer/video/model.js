/**
 * 加载一个视频形象。
 *
 * 模型目录 = avatar.json + 被引用到的视频（透明 WebM VP9）。
 * 与 Live2D 走**同一块画布**（pixi 6）：视频是普通 Sprite，
 * 现有的适配、轮廓测量、穿透判定、拖拽摇摆对它原样成立。
 *
 * URL 的基址来自清单的 base（内置在项目目录里，导入的在 userData 里）。
 * 视频不直接用 app:// 当 <video> 的 src：Chromium 的媒体管线需要
 * Range 响应，而 app:// 的实现没有——先整个 fetch 下来做成 blob URL。
 * 单个视频一两 MB，无所谓。
 */
import { getMasterVolume, onMasterVolumeChange, isOtherAudioActive } from '../pet/audio.js';

// 切换视频的淡入淡出时长（毫秒）。
// 视频带 alpha 通道，做法是「新视频在旧视频上方淡入」而不是两个都半透明——
// 后者在切换瞬间会让 Miya 整体变淡（背景透出来）。
const FADE_MS = 240;
const easeOutQuad = (t) => 1 - (1 - t) * (1 - t);

/**
 * 同时驻留的视频条数上限。
 *
 * 一条 clip 的代价是三份：blob 数据、解码缓冲、一张全尺寸纹理
 * （544×960 RGBA 约 2MB 显存）。上百条 clip 一次性全加载，
 * 渲染进程与 GPU 进程各吃掉几百 MB。
 *
 * 这里只留「正在播的 + 刚用过的」这么几条，其余按需加载、用完就淘汰。
 */
const MAX_RESIDENT = 8;

/**
 * 等纹理的尺寸出来。
 *
 * 0×0 的纹理画出来是**空的**——换 clip 时画面会整块空掉，
 * 而不是显示旧画面。所以上屏前必须确认它有尺寸。
 */
function whenSized(item) {
  const base = item?.texture?.baseTexture;
  if (!base) return Promise.resolve();
  if (base.valid && base.width > 0 && base.height > 0) return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      if (base.valid && base.width > 0 && base.height > 0) {
        base.off('loaded', done);
        resolve();
      }
    };
    base.on('loaded', done);
    // 资源一直不报尺寸时也不能把切换卡死：超时照常往下走。
    setTimeout(() => {
      base.off('loaded', done);
      resolve();
    }, 2000);
  });
}

/**
 * 等纹理里真的有画面。
 *
 * 视频每解出一帧，纹理就会更新一次（PIXI 的 VideoResource 在播放时
 * 每帧通知资源更新）。等到第一次更新，说明这一条已经有内容可画了。
 */
function whenHasFrame(item) {
  const base = item?.texture?.baseTexture;
  if (!base) return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      base.off('update', done);
      resolve();
    };
    base.on('update', done);
    // 视频始终不产帧时也不能把切换卡死：超时照常往下走。
    setTimeout(done, 1000);
  });
}

/** 释放一条视频记录占着的资源（元素、blob URL、纹理）。 */
function releaseItem(item) {
  if (!item) return false;
  const held = Boolean(item.texture || item.video);
  try {
    item.video?.pause();
    item.video?.removeAttribute('src');
    item.video?.load?.();
  } catch {
    /* ignore */
  }
  item.video = null;
  try {
    item.texture?.destroy(true);
  } catch {
    /* ignore */
  }
  item.texture = null;
  item.pending = null;
  if (item.url) {
    try {
      URL.revokeObjectURL(item.url);
    } catch {
      /* ignore */
    }
    item.url = null;
  }
  return held;
}

export async function loadVideoModel(manifest, opts = {}) {
  const PIXI = window.PIXI;
  if (!PIXI?.Sprite || !PIXI?.Texture) throw new Error('PIXI 运行时没有加载');
  const base = manifest?.clipBase || manifest?.base || '/assets/models';
  // 有服装时 clip 相对服装目录（模型目录下的 outfit 子目录），
  // 没有服装时相对模型目录——那正是形象 id。
  const dir = manifest?.dir ? `${base}/${manifest.dir}` : `${base}/${manifest.id}`;
  const clips = Array.isArray(manifest?.clips) ? manifest.clips.filter((v) => v.file) : [];
  if (clips.length === 0) throw new Error('视频形象没有任何可用的视频');

  const isUnlocked = typeof opts?.isUnlocked === 'function' ? opts.isUnlocked : () => true;

  // 一条 clip = 一条记录。video/url/texture 按需加载，用完可以扔。
  const items = clips.map((clip) => ({
    clip,
    video: null,
    url: null,
    texture: null,
    pending: null,
    used: 0,
  }));
  const byId = new Map(items.map((it) => [it.clip.id, it]));

  // 驻留中的记录（已加载、未被淘汰）。
  const resident = [];
  let clock = 0;
  let disposed = false;
  // 预取好的下一条待机：播完这条就轮到它，替下轮省一次加载。
  let prefetchedIdle = null;

  // 待机池：semantic === 'idle' 的条目，且**已解锁**。
  // 池里有多条时：每条播一次，播完随机/按序换下一条（idleStrategy，默认 random）；
  // 只有一条时：照旧按 config 的 loop 循环。
  //
  // 池是现算的：解锁集合是主进程后给的，模型早就加载好了。
  const idlePool = () => clips.filter((c) => c.semantic === 'idle' && isUnlocked(c.id) !== false);
  const inPoolMode = () => idlePool().length > 1;
  const rotation = manifest?.idleStrategy === 'sequence' ? 'sequence' : 'random';
  const isIdleClip = (item) => item.clip.semantic === 'idle';

  const pickNextIdle = (currentClipId) => {
    const pool = idlePool();
    if (pool.length <= 1) return pool[0] || null;
    if (rotation === 'sequence') {
      const idx = pool.findIndex((c) => c.id === currentClipId);
      return pool[(idx + 1) % pool.length];
    }
    // 随机，但不重复同一条
    let next = pool[Math.floor(Math.random() * pool.length)];
    while (next.id === currentClipId && pool.length > 1) {
      next = pool[Math.floor(Math.random() * pool.length)];
    }
    return next;
  };

  const sprite = new PIXI.Sprite(PIXI.Texture.EMPTY);
  sprite.__kind = 'video';
  sprite.__items = items;
  // 正在上屏的记录、正在淡入的记录、正挂在本体上的纹理：
  // 它们不能被淘汰——纹理被销毁会当场变空白。
  sprite.__currentClip = null;
  sprite.__displayedItem = null;
  sprite.__fade = null;

  /** 淘汰最久没用的驻留记录，直到驻留数回到上限内。 */
  function evict() {
    if (resident.length <= MAX_RESIDENT) return;
    const pinned = new Set();
    if (sprite.__currentClip) pinned.add(sprite.__currentClip);
    if (sprite.__displayedItem) pinned.add(sprite.__displayedItem);
    if (sprite.__fade?.to) pinned.add(sprite.__fade.to);
    const candidates = resident.filter((it) => !pinned.has(it)).sort((a, b) => a.used - b.used);
    let i = 0;
    while (resident.length > MAX_RESIDENT && i < candidates.length) {
      const it = candidates[i++];
      releaseItem(it);
      const idx = resident.indexOf(it);
      if (idx >= 0) resident.splice(idx, 1);
    }
  }

  /**
   * 加载一条 clip：fetch → blob → <video> → 纹理。
   *
   * 并发调用同一条时共用同一个 Promise：视频文件不小，
   * 重复 fetch 同一份是纯浪费。
   */
  function loadItem(item) {
    if (item.texture) {
      item.used = ++clock;
      return Promise.resolve(item);
    }
    if (item.pending) return item.pending;
    const task = (async () => {
      // 清单是用户提供的文件：file 可能指向目录外的东西。
      // 这里只认模型目录内的相对路径，与主进程的 resolveInside 同规格。
      const rel = String(item.clip.file).replace(/\\/g, '/');
      if (/^([a-zA-Z]:)?\//.test(rel) || rel.split('/').includes('..')) {
        throw new Error(`视频路径越界：${item.clip.file}`);
      }
      const res = await fetch(`${dir}/${rel.split('/').map(encodeURIComponent).join('/')}`);
      if (!res.ok) throw new Error(`视频加载失败：${item.clip.file}（HTTP ${res.status}）`);
      const blob = await res.blob();
      // 销毁与取文件是并发的：模型没了就别再把资源捡起来。
      if (disposed) return null;
      const url = URL.createObjectURL(blob);
      const video = document.createElement('video');
      video.muted = !item.clip.sound;
      video.volume = getMasterVolume();
      video.preload = 'auto';
      video.loop = false;
      video.playsInline = true;
      // 一次性动作不打断观感：播完切回待机（见 motion()）。
      video.src = url;
      // 元素一建好就挂到记录上：销毁模型时能把它一并收走。
      item.video = video;
      item.url = url;
      // 等到「够播」再往下走（readyState ≥ 3 / HAVE_FUTURE_DATA）。
      //
      // 停在 readyState 2 就创建 PIXI 的 VideoResource 会有两个后果：
      // 资源发现视频还没准备好，会调 video.load() 把元素**重置**一遍——
      // 已经解出来的帧被丢掉，随后那次 play() 也被 load() 打断（AbortError）。
      // 于是纹理始终拿不到内容，画面整块空掉。
      await new Promise((resolveMeta, rejectMeta) => {
        const ok = () => {
          video.removeEventListener('error', fail);
          video.removeEventListener('canplay', ok);
          video.removeEventListener('canplaythrough', ok);
          resolveMeta();
        };
        const fail = () => {
          video.removeEventListener('canplay', ok);
          video.removeEventListener('canplaythrough', ok);
          rejectMeta(new Error(`视频无法读取：${item.clip.file}`));
        };
        video.addEventListener('canplay', ok, { once: true });
        video.addEventListener('canplaythrough', ok, { once: true });
        video.addEventListener('error', fail, { once: true });
        if (video.readyState >= 3 && video.videoWidth > 0) ok();
      });
      if (disposed) return null;
      // VideoResource 默认 autoPlay：交给 PIXI 自己播的话，
      // 同一时刻会有多条视频在解码，而屏幕上只显示一个。
      // 关掉，播哪条由 motion() 决定。
      if (PIXI.VideoResource) {
        const resource = new PIXI.VideoResource(video, { autoPlay: false });
        item.texture = new PIXI.Texture(new PIXI.BaseTexture(resource));
      } else {
        item.texture = PIXI.Texture.from(video);
      }
      // 尺寸没出来的纹理画出来是一片空白：换 clip 时会整块空掉。
      await whenSized(item);
      if (disposed) return null;
      item.used = ++clock;
      resident.push(item);
      attachEnded(item);
      evict();
      return item;
    })();
    item.pending = task;
    return task.catch((err) => {
      item.pending = null;
      throw err;
    });
  }

  /**
   * 收尾中的淡入淡出：立即让本体显示目标纹理，并移除覆盖层。
   * 换视频时如果上一次淡入还没结束，先走这条路——
   * 舞台上最多只挂一个覆盖层，快速连切也不会叠出一串残影。
   */
  const finishFade = () => {
    const fade = sprite.__fade;
    if (!fade) return;
    sprite.__fade = null;
    sprite.texture = fade.to.texture;
    sprite.__displayedItem = fade.to;
    if (fade.overlay.parent) fade.overlay.parent.removeChild(fade.overlay);
    // 覆盖层和本体共用同一张纹理：销毁覆盖层时不能连纹理一起销毁
    fade.overlay.destroy({ texture: false, baseTexture: false });
  };

  /**
   * 切到 item 的画面：淡入而不是硬切。
   *
   * 本体（旧视频的定格帧）保持不透明，覆盖层（新视频）从 0 淡入到 1，
   * 结束后纹理归本体、覆盖层移除——视觉上新旧无缝交接。
   */
  const fadeTo = (item) => {
    finishFade();
    sprite.__currentClip = item;
    const parent = sprite.parent;
    // 还没上屏（加载阶段）：没有旧画面可淡，直接切
    if (!parent) {
      sprite.texture = item.texture;
      sprite.__displayedItem = item;
      return;
    }
    const overlay = new PIXI.Sprite(item.texture);
    overlay.anchor.copyFrom(sprite.anchor);
    overlay.scale.copyFrom(sprite.scale);
    overlay.position.copyFrom(sprite.position);
    overlay.alpha = 0;
    parent.addChild(overlay);
    sprite.__fade = { overlay, to: item, start: performance.now() };
    const tick = () => {
      const fade = sprite.__fade;
      if (!fade || fade.overlay !== overlay) return; // 已被收尾或顶掉
      // 每帧对齐到本体：淡入过程中窗口可能被拖动/缩放
      overlay.anchor.copyFrom(sprite.anchor);
      overlay.scale.copyFrom(sprite.scale);
      overlay.position.copyFrom(sprite.position);
      const t = Math.min(1, (performance.now() - fade.start) / FADE_MS);
      overlay.alpha = easeOutQuad(t);
      if (t >= 1) {
        finishFade();
        return;
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };

  /**
   * 切到 item：先播起来，等它真的有了画面，再淡入。
   *
   * 等这一下是关键：新 clip 的纹理里还没有内容时淡入，
   * 交接的瞬间屏幕上就是一片空白——Miya 像是凭空消失了一下。
   */
  const switchTo = async (item) => {
    if (disposed) return;
    sprite.__currentClip?.video?.pause();
    playItem(item);
    await whenHasFrame(item);
    if (disposed) return;
    fadeTo(item);
  };

  const playItem = (item) => {
    const v = item.video;
    if (!v) return;
    v.muted = !item.clip.sound;
    // 切 clip 的这一刻，如果别的声音正在响（音乐 / Miya 在说话 / 提示音没收完），
    // 原声折半——不然两种声音叠在一起，谁也听不清。
    // 记到条目上：之后总音量变了、或这一段里又响起别的声音，都不再变动，
    // 这个决定只在「切 clip」这个时刻做。
    item.__halved = item.clip.sound === true && isOtherAudioActive();
    v.volume = getMasterVolume() * (item.__halved ? 0.5 : 1);
    // 池化模式：待机条目按一次性片段播放（播完换下一条），loop 失效。
    v.loop = item.clip.loop === true && !(inPoolMode() && isIdleClip(item));
    try {
      // 只在真的播过之后才回到开头：给还没开始播的视频设 currentTime
      // 会打断正在进行的播放，画面整块空掉。
      if (v.currentTime > 0) v.currentTime = 0;
    } catch {
      /* 元数据还没就绪时设 currentTime 会抛——忽略，播就行了 */
    }
    v.play()?.catch?.(() => {
      // 播放被拒时再试一次：这条 clip 停在空白上就等于 Miya 凭空消失。
      setTimeout(() => v.play()?.catch?.(() => {}), 120);
    });
  };

  /**
   * 预取下一条待机。
   *
   * 按需加载的代价是：轮换到下一条时要多等一次下载与解码。
   * 待机轮换是自动发生的，等一下就看得出来——所以提前把下一条备好。
   */
  const prefetchNextIdle = (currentClipId) => {
    if (!inPoolMode()) return;
    const clip = pickNextIdle(currentClipId);
    if (!clip) return;
    const item = byId.get(clip.id);
    if (!item) return;
    prefetchedIdle = item;
    loadItem(item).catch(() => {
      if (prefetchedIdle === item) prefetchedIdle = null;
    });
  };

  /** 切到下一条待机（池里随机/按序的下一条）。 */
  const playNextIdle = async (fromClipId) => {
    const pre = prefetchedIdle;
    prefetchedIdle = null;
    const next = pre && pre.clip.id !== fromClipId ? pre.clip : pickNextIdle(fromClipId);
    if (!next) return;
    const item = byId.get(next.id);
    if (!item) return;
    await loadItem(item);
    if (disposed) return;
    sprite.__idleClip = item;
    await switchTo(item);
    prefetchNextIdle(item.clip.id);
  };

  const backToIdle = async () => {
    if (inPoolMode()) {
      await playNextIdle(sprite.__currentClip?.clip?.id);
      return;
    }
    const idle = sprite.__idleClip;
    if (!idle || sprite.__currentClip === idle) return;
    await loadItem(idle);
    if (disposed) return;
    await switchTo(idle);
  };

  function attachEnded(item) {
    const v = item.video;
    if (!v) return;
    // 池化待机条目的 'ended' = 轮到下一条，不切回"待机"这一固定 clip。
    if (inPoolMode() && isIdleClip(item)) {
      v.addEventListener('ended', () => {
        if (disposed) return;
        if (sprite.__currentClip === item) playNextIdle(item.clip.id).catch(() => {});
      });
      return;
    }
    if (item.clip.loop) return;
    // 一次性动作播完回待机：循环类视频永远不会触发 'ended'。
    v.addEventListener('ended', () => {
      // 这个监听挂在**所有**一次性视频上：只认当前上屏的是自己时才回切。
      if (disposed) return;
      if (sprite.__currentClip === item) backToIdle().catch(() => {});
    });
  }

  // 原声响度跟随总音量：淡入淡出期间覆盖层与本体共用同一个 <video>，
  // 改这里就够了，不用分别对两个 Sprite 做处理。
  // __halved（切 clip 那一刻别的声音在响，原声减半）记在条目上：
  // 之后总音量变了也照着折半走，不会忽然跳回全响。
  sprite.__unsubscribeVolume = onMasterVolumeChange((v) => {
    for (const item of resident) {
      if (item.video) item.video.volume = v * (item.__halved ? 0.5 : 1);
    }
  });
  // 形象被换掉时，异步的加载/切换必须立刻收手：
  // 否则上一秒的加载会把画面切到已经下架的模型上。
  sprite.__markDisposed = () => {
    disposed = true;
  };

  // 待机：优先池里随机挑一条，否则退回第一个已解锁的 loop，再退回第一个。
  const initialPool = idlePool();
  let initialClip = null;
  if (initialPool.length > 0) {
    initialClip = inPoolMode()
      ? initialPool[Math.floor(Math.random() * initialPool.length)]
      : initialPool[0];
  } else {
    initialClip =
      clips.find((c) => c.loop && isUnlocked(c.id) !== false) ||
      clips.find((c) => isUnlocked(c.id) !== false) ||
      clips[0];
  }
  const initialItem = byId.get(initialClip.id);
  await loadItem(initialItem);
  if (disposed) {
    releaseItem(initialItem);
    return sprite;
  }
  sprite.texture = initialItem.texture;
  sprite.__currentClip = initialItem;
  sprite.__displayedItem = initialItem;
  sprite.__idleClip = initialItem;

  // 待机视频先跑着——第一个上屏的画面就是它的第一帧。
  playItem(initialItem);
  // 等第一帧真的解出来再交出去：空纹理上屏等于 Miya 一开始就不存在。
  await whenHasFrame(initialItem);
  if (disposed) {
    releaseItem(initialItem);
    return sprite;
  }
  prefetchNextIdle(initialItem.clip.id);

  /**
   * 语义 → 视频动作。group 就是 clips[].id；每个视频恒为 1 个动作。
   *
   * index 的存在与否区分两种调用：右键菜单点播 index=0（显式请求），
   * 空闲计时器只传 group（背景重播）。待机池轮换时，背景重播是 no-op——
   * 它不该在 laugh 或另一个待机播放到一半时把画面切走。
   *
   * loop 的视频 = 换一个「常驻待机」；一次性的 = 播完自动回待机。
   * 未知 group 返回 false：交互层据此知道「这个形象没有这个能力」。
   */
  sprite.motion = async (group, index) => {
    const explicit = typeof index === 'number';
    const item = byId.get(group);
    if (!item) return false;
    // 未解锁的动作不放行（纵深防御：菜单与提示词已经挡过一层）。
    if (isUnlocked(group) === false) return false;
    if (inPoolMode() && isIdleClip(item) && !explicit) {
      const cur = sprite.__currentClip;
      if (cur && cur.video && !cur.video.paused) return true;
    }
    await loadItem(item);
    if (disposed) return false;
    if (item.clip.loop) {
      sprite.__idleClip = item;
    }
    if (sprite.__currentClip === item) {
      // 待机本来就在播：菜单/计时器再触发一次不重置它——
      // 每 20 秒被 idle 计时器重置第 0 帧，待机会一顿一顿的。
      const playing = item.video && !item.video.paused && item.video.currentTime > 0;
      if ((item.clip.loop || isIdleClip(item)) && playing) {
        return true;
      }
      playItem(item);
      return true;
    }
    await switchTo(item);
    return true;
  };

  return sprite;
}

/** 释放视频形象占用的资源：暂停视频、撤销 blob URL、销毁纹理与 Sprite。 */
export function disposeVideoModel(model) {
  if (!model) return 0;
  let released = 0;
  // 淡入淡出进行到一半时来销毁：覆盖层是本体的**兄弟节点**，不在本体里面，
  // 默认的 destroy({ children: true }) 带不走它，必须先手动摘掉；
  // __fade 置 null 也会让未完的 rAF tick 直接退出。
  const fade = model.__fade;
  if (fade) {
    if (fade.overlay.parent) fade.overlay.parent.removeChild(fade.overlay);
    try {
      fade.overlay.destroy({ texture: false, baseTexture: false });
    } catch {
      /* ignore */
    }
    model.__fade = null;
  }
  model.__unsubscribeVolume?.();
  model.__markDisposed?.();
  for (const item of model.__items || []) {
    if (releaseItem(item)) released += 1;
  }
  try {
    if (model.parent) model.parent.removeChild(model);
    model.destroy({ children: true });
  } catch {
    /* ignore */
  }
  return released;
}

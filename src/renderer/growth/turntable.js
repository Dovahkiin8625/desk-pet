// One player per island, independent of the open sheet and of the
// desktop music plugin. The backpack preview always has audio priority.
export function setupTurntable({ openSheet, closeSheet, closeItem, showToast, formatSeconds }) {
  const $ = id => document.getElementById(id);
  const scene = () => $('island').contentWindow?.island;
  const audio = $('deck'), preview = $('item-audio'), list = $('tracks');
  const starter = {
    key: 'island', label: '潮汐来信', cover: '../island/view0.jpg',
    media: 'shore.mp3', word: '写给栖风岛的第一首小曲。',
  };
  let queue = [starter], current = starter, signature = null;
  const saved = localStorage.getItem('island-volume');
  if (saved !== null && Number(saved) >= 0 && Number(saved) <= 100) $('loudness').value = saved;
  let listening = false;
  const volume = () => { audio.volume = Number($('loudness').value) / 100 * (listening ? 0.16 : 1); };
  window.addEventListener('island-echo', e => { listening = e.detail; volume(); });
  volume();

  function time() {
    const duration = Number.isFinite(audio.duration) ? audio.duration : 0;
    $('elapsed').textContent = formatSeconds(audio.currentTime);
    $('duration').textContent = duration ? formatSeconds(duration) : '–:––';
    $('seek').disabled = !duration;
    $('seek').value = duration ? audio.currentTime * 1000 / duration : 0;
  }
  function sync() {
    const on = !audio.paused && !audio.ended;
    scene()?.musicPlaying(on || !preview.paused);
    $('panel-music').classList.toggle('spinning', on);
    $('track-state').textContent = audio.error ? '暂时无法播放' : on ? '正在播放' : audio.currentTime ? '已暂停' : '等待落针';
    $('play-track').setAttribute('aria-label', on ? '暂停' : '播放');
    $('play-track').title = on ? '暂停' : '播放';
    $('play-track').innerHTML = '<svg viewBox="0 0 24 24">' +
      (on ? '<path stroke-width="4" d="M8 5v14M16 5v14"/>' : '<path fill="currentColor" d="M6 4v16l13-8Z"/>') + '</svg>';
  }
  function select(track) {
    current = track;
    $('album-cover').src = track.cover || track.image;
    $('track-title').textContent = track.label;
    $('track-quote').textContent = track.word || '来自 Miya 的收藏';
    for (const row of list.children) row.setAttribute('aria-current', String(row.dataset.key === track.key));
    audio.src = track.media;
    time();
    sync();
  }
  async function play(track = current) {
    preview.pause();
    if (track.key !== current.key || audio.error) select(track);
    try { await audio.play(); }
    catch (e) { if (e.name !== 'AbortError') showToast('唱片播放失败，请检查本地音频', false); }
  }
  function skip(step) {
    const i = queue.findIndex(track => track.key === current.key);
    if (queue.length === 1) audio.currentTime = 0;
    void play(queue[(i + step + queue.length) % queue.length]);
  }
  function update(items) {
    const records = items.filter(it => it.category === 'record' && it.unlocked && !it.trashed && it.media);
    const key = JSON.stringify(records.map(r => [r.key, r.media, r.label, r.cover]));
    if (key === signature) return;
    signature = key;
    queue = [starter, ...records];
    $('record-count').textContent = records.length ? queue.length + ' 首' : '升级收集更多唱片';
    list.replaceChildren(...queue.map((track, i) => {
      const button = document.createElement('button');
      button.dataset.key = track.key;
      const order = document.createElement('span'), img = document.createElement('img');
      order.textContent = String(i + 1).padStart(2, '0');
      img.src = track.cover || track.image;
      img.alt = '';
      button.append(order, img, track.label);
      button.onclick = () => void play(track);
      button.setAttribute('aria-current', String(current.key === track.key));
      return button;
    }));
    const valid = queue.find(it => it.key === current.key);
    if (!valid || !audio.getAttribute('src') || current.media !== valid.media) select(valid || starter);
  }

  $('play-track').onclick = () => audio.paused ? play() : audio.pause();
  $('previous-track').onclick = () => skip(-1);
  $('next-track').onclick = () => skip(1);
  $('repeat-track').onclick = e => {
    audio.loop = !audio.loop;
    e.currentTarget.setAttribute('aria-pressed', String(audio.loop));
  };
  $('loudness').oninput = e => {
    volume();
    localStorage.setItem('island-volume', e.target.value);
  };
  $('seek').oninput = e => {
    if (Number.isFinite(audio.duration)) audio.currentTime = audio.duration * e.target.value / 1000;
  };
  $('dance').onclick = () => {
    if (!scene()?.dance()) return showToast('请先结束当前活动，或换上有舞蹈动作的服装', false);
    if (audio.paused) void play();
    closeSheet();
  };
  $('take-record').onclick = () => {
    const track = queue.find(it => it.key === $('take-record').dataset.key);
    if (!track) return;
    const offset = preview.currentTime;
    closeItem();
    scene()?.goToPlayer?.();
    openSheet('music');
    select(track);
    audio.currentTime = offset;
    void play();
  };
  audio.onended = () => skip(1);
  audio.ontimeupdate = audio.onloadedmetadata = time;
  audio.onpause = audio.onplay = audio.onerror = sync;
  preview.addEventListener('play', () => { audio.pause(); sync(); });
  preview.addEventListener('pause', sync);
  preview.addEventListener('ended', sync);
  window.addEventListener('island-ready', sync);
  update([]);
  return { update };
}

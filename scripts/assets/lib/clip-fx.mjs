// 绿幕原片的两条产物：铺绿幕的 mp4 与抠出透明通道的 webm。
import { spawnSync } from 'node:child_process';

/** 抠绿幕并转成透明 WebM（带原声）。 */
export function keyOut(src, dest, spec) {
  const { fps, frames } = spec.video;
  const { color, similarity, blend } = spec.keying;
  const res = spawnSync(
    'ffmpeg',
    [
      '-y', '-v', 'error', '-i', src,
      '-vf',
      [
        `fps=${fps}`,
        `trim=duration=${frames / fps}`,
        'setpts=PTS-STARTPTS',
        'format=rgba',
        `chromakey=${color}:${similarity}:${blend}`,
        'despill=type=green:mix=0.7',
      ].join(','),
      '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-auto-alt-ref', '0', '-row-mt', '1',
      '-crf', '34', '-b:v', '0',
      '-c:a', 'libopus', '-b:a', '64k',
      dest,
    ],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  );
  if (res.status !== 0) throw new Error(`ffmpeg 抠像失败：${res.stderr?.slice(-400)}`);
}

/** 存一份绿幕原片：抠掉原片的绿，再铺到标准绿幕上。 */
export function screenMp4(src, dest, spec) {
  const { fps, frames, width, height } = spec.video;
  const { color, similarity, blend, screenColor } = spec.keying;
  const res = spawnSync(
    'ffmpeg',
    [
      '-y', '-v', 'error', '-i', src,
      '-filter_complex',
      [
        `[0:v]fps=${fps},trim=duration=${frames / fps},setpts=PTS-STARTPTS,format=rgba,` +
          `chromakey=${color}:${similarity}:${blend},despill=type=green:mix=0.7[fg]`,
        `color=c=${screenColor}:s=${width}x${height}[bg]`,
        '[bg][fg]overlay=shortest=1:format=auto,format=yuv420p[v]',
      ].join(';'),
      '-map', '[v]', '-map', '0:a?',
      '-c:v', 'libx264', '-crf', '18', '-preset', 'veryfast',
      '-c:a', 'aac', '-b:a', '128k',
      '-movflags', '+faststart',
      dest,
    ],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  );
  if (res.status !== 0) throw new Error(`ffmpeg 存原片失败：${res.stderr?.slice(-400)}`);
}

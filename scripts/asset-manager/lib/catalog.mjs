// 八个素材分类与各自的「应用到项目」预设。
//
// .assets 是原始素材，assets 是工程实际使用的产物。
// 预设描述原始素材该怎么变成产物：格式、尺寸、缩略图。
// 清单里的素材信息（名称、分组、档位）也在页面上配，配完就是 manifest.json。
import { extname } from 'node:path';

const IMAGE = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp']);
const VIDEO = new Set(['.mp4', '.webm', '.mov']);
const TEXT = new Set(['.json', '.css', '.txt', '.md', '.svg']);

/** 文件属于哪一类，用来决定预览方式。 */
export function mediaKind(rel) {
  const ext = extname(rel).toLowerCase();
  if (IMAGE.has(ext)) return 'image';
  if (VIDEO.has(ext)) return 'video';
  if (TEXT.has(ext)) return 'text';
  return 'file';
}

/**
 * 原始素材到产物的路径映射。
 * 默认同名同路径，只有壁纸会把 png 转成 jpg。
 */
export function outputRel(category, rel) {
  const rule = category.rule;
  if (!rule?.image || rule.image.format !== 'jpg') return rel;
  const ext = extname(rel).toLowerCase();
  if (ext !== '.png' && ext !== '.jpg' && ext !== '.jpeg') return rel;
  return rel.slice(0, -ext.length) + '.jpg';
}

/** 缩略图规则：只有壁纸有单独的 thumbs 目录。 */
export function thumbRule(category, rel) {
  const rule = category.rule;
  if (!rule?.thumb) return null;
  if (!rel.replace(/\\/g, '/').startsWith('thumbs/')) return null;
  return rule.thumb;
}

/** 徽章指标的可选值，跟成长系统读的是同一套。 */
export const METRICS = [
  { value: 'enabled', label: '启用成长系统' },
  { value: 'runtimeMs', label: '累计陪伴时长' },
  { value: 'night', label: '夜间时段' },
  { value: 'nightCount', label: '夜间次数' },
  { value: 'streak', label: '连续打卡' },
  { value: 'checkinTotal', label: '打卡总数' },
  { value: 'quizAnswered', label: '答题数' },
  { value: 'quizCorrect', label: '答对数' },
  { value: 'quizRate', label: '答题正确率' },
  { value: 'quizStreak', label: '连续答对' },
  { value: 'level', label: '等级' },
  { value: 'unlockedActions', label: '解锁动作' },
  { value: 'themes', label: '主题' },
  { value: 'themeDays', label: '主题天数' },
  { value: 'allBadges', label: '徽章收集' },
];

export const CATEGORIES = [
  {
    id: 'avatars',
    label: '头像',
    desc: '聊天面板里的形象头像',
    rule: { image: { format: 'png', maxEdge: 1024 } },
    manifest: {
      file: 'manifest.json',
      list: 'items',
      paths: ['image'],
      fields: [
        { key: 'id', label: '标识', type: 'text', readonly: true },
        { key: 'label', label: '名称', type: 'text' },
      ],
    },
  },
  {
    id: 'badges',
    label: '徽章',
    desc: '成就徽章与等级图标',
    rule: { image: { format: 'png', maxEdge: 512, trimSquare: true } },
    manifest: {
      file: 'manifest.json',
      list: 'achievements',
      groups: true,
      tiers: true,
      fields: [
        { key: 'id', label: '标识', type: 'text', readonly: true },
        { key: 'name', label: '名称', type: 'text' },
        { key: 'group', label: '分组', type: 'select', options: 'groups' },
        { key: 'tier', label: '档位', type: 'select', options: 'tiers' },
        { key: 'hint', label: '提示', type: 'text' },
        { key: 'metric', label: '指标', type: 'select', options: 'metrics' },
        { key: 'goal', label: '目标', type: 'number' },
      ],
    },
  },
  {
    id: 'frames',
    label: '头像框',
    desc: '头像外圈装饰',
    rule: { image: { format: 'png', maxEdge: 512 } },
  },
  {
    id: 'icons',
    label: '应用图标',
    desc: '窗口与托盘图标',
    rule: { image: { format: 'png', maxEdge: 512 } },
  },
  {
    id: 'wallpapers',
    label: '壁纸',
    desc: '桌面背景，含缩略图',
    rule: {
      image: { format: 'jpg', maxEdge: 3840, quality: 86 },
      thumb: { format: 'jpg', maxEdge: 480, quality: 80 },
    },
    manifest: {
      file: 'manifest.json',
      list: 'items',
      paths: ['image', 'thumb'],
      fields: [
        { key: 'id', label: '标识', type: 'text', readonly: true },
        { key: 'label', label: '名称', type: 'text' },
      ],
    },
  },
  {
    id: 'house',
    label: '小窝',
    desc: '房间场景片与预览图',
    rule: { media: { copy: true } },
    manifestNaming: true,
    rooms: true,
  },
  {
    id: 'models',
    label: '形象',
    desc: '视频形象、动作片与预览动图',
    rule: { media: { copy: true } },
    modelIndex: true,
  },
  {
    id: 'themes',
    label: '主题',
    desc: '界面配色样式',
    rule: { text: { copy: true } },
    manifest: {
      file: 'manifest.json',
      list: 'items',
      fields: [
        { key: 'id', label: '标识', type: 'text', readonly: true },
        { key: 'label', label: '名称', type: 'text' },
      ],
    },
  },
];

export const CATEGORY_MAP = new Map(CATEGORIES.map((c) => [c.id, c]));

export function basenameNoExt(rel) {
  const base = rel.replace(/\\/g, '/').split('/').pop() || '';
  const dot = base.lastIndexOf('.');
  return dot > 0 ? base.slice(0, dot) : base;
}

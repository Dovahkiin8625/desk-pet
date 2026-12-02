/**
 * 小玩意：Miya 在家里翻出来的小东西。
 *
 * 每一件都是一个收集项：图片在 `assets/house/trinkets/<id>.png`，
 * 阶段是解锁它需要的好感阶段（0 是「陌生」，越往后越难遇见）。
 *
 * 纯数据，不引 electron，可单测。
 */

/** 十二件小玩意。 */
export const TRINKETS = Object.freeze([
  {
    id: 'shell',
    label: '贝壳',
    stage: 0,
    place: '窗台底下',
    word: '在窗台底下捡的，纹路像一张地图。',
    image: '/assets/house/trinkets/shell.png',
  },
  {
    id: 'button',
    label: '布纽扣',
    stage: 0,
    place: '沙发缝',
    word: '沙发缝里掉出来的，线头还连着。',
    image: '/assets/house/trinkets/button.png',
  },
  {
    id: 'hairpin',
    label: '小发卡',
    stage: 0,
    place: '梳妆台',
    word: '梳妆台抽屉里翻到的，珍珠有点发暗了。',
    image: '/assets/house/trinkets/hairpin.png',
  },
  {
    id: 'marble',
    label: '玻璃弹珠',
    stage: 1,
    place: '花盆下',
    word: '花盆底下滑出来的，蓝白相转，转起来很好看。',
    image: '/assets/house/trinkets/marble.png',
  },
  {
    id: 'bookmark',
    label: '旧书签',
    stage: 1,
    place: '书桌',
    word: '夹在书里的，干干净净，一个字都没有。',
    image: '/assets/house/trinkets/bookmark.png',
  },
  {
    id: 'feather',
    label: '白羽毛',
    stage: 1,
    place: '阳台',
    word: '阳台上飘下来的，比我想象的软。',
    image: '/assets/house/trinkets/feather.png',
  },
  {
    id: 'key',
    label: '铜钥匙',
    stage: 2,
    place: '门口',
    word: '门口地毯底下压着的，齿磨圆了，配什么锁都不知道了。',
    image: '/assets/house/trinkets/key.png',
  },
  {
    id: 'postcard',
    label: '旧明信片',
    stage: 2,
    place: '抽屉',
    word: '抽屉里翻出来的明信片，正面只写了「一切顺利」。',
    image: '/assets/house/trinkets/postcard.png',
  },
  {
    id: 'pocketwatch',
    label: '旧怀表',
    stage: 3,
    place: '床头',
    word: '床头柜上的，停在四点二十。',
    image: '/assets/house/trinkets/pocketwatch.png',
  },
  {
    id: 'driedflower',
    label: '干枯的花',
    stage: 3,
    place: '书架',
    word: '书架上压干的花，忘了是哪天摘的。',
    image: '/assets/house/trinkets/driedflower.png',
  },
  {
    id: 'redthread',
    label: '红绳',
    stage: 4,
    place: '缝纫篮',
    word: '缝纫篮里的红绳，打了个死结，谁系的呢。',
    image: '/assets/house/trinkets/redthread.png',
  },
  {
    id: 'musicbox',
    label: '八音盒',
    stage: 4,
    place: '柜子深处',
    word: '柜子最里面翻出来的八音盒，拧一下还能响。',
    image: '/assets/house/trinkets/musicbox.png',
  },
]);

/** 某件小玩意。 */
export function trinketById(id) {
  return TRINKETS.find((t) => t.id === id) || null;
}

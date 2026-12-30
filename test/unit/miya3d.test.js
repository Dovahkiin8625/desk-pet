import test from 'node:test';
import assert from 'node:assert/strict';
import {miyaOutfit} from '../../src/shared/miyaOutfits.js';
import {normalizeOutfit} from '../../src/shared/outfits.js';
import {sanitizeSettings} from '../../src/main/settings.js';

test('旧存档沿用 outfitId，桌面默认使用视频',()=>{
 const old=sanitizeSettings({outfitId:'winter_knit'});
 assert.equal(old.desktop3d,false);
 assert.equal(old.outfitId,'winter_knit');
 assert.equal(sanitizeSettings({...old,desktop3d:true}).desktop3d,true);
 assert.equal(sanitizeSettings({...old,desktop3d:'true'}).desktop3d,false);
});
test('同一套服装只匹配 Miya 自己的资源',()=>{
 const suits=['ivory_sweater','winter_knit','bunny_hoodie','lace_stockings_set','bathrobe_kimono','gothic_lolita','resort_summer'];
 for(const id of suits){
  const one=miyaOutfit('miya',id);
  assert.equal(one.avatar,'miya');
  one.values.top='changed';
  assert.notEqual(miyaOutfit('miya',id).values.top,'changed');
  assert.equal(miyaOutfit('other',id),null);
 }
 assert.equal(miyaOutfit('miya','unknown'),null);
 assert.equal(miyaOutfit('miya','winter_knit',false),null);
});
test('服装配置只引用已知整套预设，不能更改身体或指定资源路径',()=>{
 const o=normalizeOutfit({runtime3d:{top:'knit',bottom:'shorts',height:1}},{id:'example'});
 assert.deepEqual(miyaOutfit('miya',o.id,o.runtime3d).values,{top:'knit',bottom:'shorts'});
 assert.equal(miyaOutfit('miya','example',{full:'../../evil'}),null);
});

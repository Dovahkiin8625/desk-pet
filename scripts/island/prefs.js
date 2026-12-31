const assets=Object.fromEntries(['bark','fern','flower','grass','plant','wash','wood'].map(k=>[k,'./asset_'+k+'.jpg']));
const thumbnails=Array.from({length:13},(_,i)=>'./view'+i+'.jpg');
const islandPrefs={};
const prefKey='miya.island.environment.v1';
try{
 const saved=JSON.parse(localStorage.getItem(prefKey)||'{}');
 for(const [k,limit] of Object.entries({decor:3,room2:3,room3:3,room4:3,room5:3})){
   if(Number.isInteger(saved[k])&&saved[k]>=0&&saved[k]<limit)islandPrefs[k]=saved[k];
 }
 if(typeof saved.showFps==='boolean')islandPrefs.showFps=saved.showFps
 if(typeof saved.toon==='boolean')islandPrefs.toon=saved.toon
 if(Number.isFinite(saved.studioLine))islandPrefs.studioLine=Math.min(100,Math.max(0,saved.studioLine))
 if(typeof saved.autonomy==='boolean')islandPrefs.autonomy=saved.autonomy
 if(typeof saved.climateHidden==='boolean')islandPrefs.climateHidden=saved.climateHidden;
}catch{}
function rememberIsland(k,value){
 islandPrefs[k]=value;
 try{localStorage.setItem(prefKey,JSON.stringify(islandPrefs))}catch{}
}

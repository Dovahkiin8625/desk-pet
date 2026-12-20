const assets=Object.fromEntries(['bark','fern','flower','grass','plant','wash','wood'].map(k=>[k,'./asset_'+k+'.jpg']));
const thumbnails=Array.from({length:13},(_,i)=>'./view'+i+'.jpg');
const islandPrefs={};
const prefKey='miya.island.environment.v1';
try{
 const saved=JSON.parse(localStorage.getItem(prefKey)||'{}');
 for(const [k,limit] of Object.entries({season:4,time:4,weather:6,decor:3})){
   if(Number.isInteger(saved[k])&&saved[k]>=0&&saved[k]<limit)islandPrefs[k]=saved[k];
 }
}catch{}
function rememberIsland(k,value){
 islandPrefs[k]=value;
 try{localStorage.setItem(prefKey,JSON.stringify(islandPrefs))}catch{}
}

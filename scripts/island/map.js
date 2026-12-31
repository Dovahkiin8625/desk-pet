// Both north-up charts use the same x/z axes as walking and Miya's routes.
function setupMiniMap(){
 const root=$('map'),fold=$('foldMap'),body=$('mapBody'),layer=$('mapLayer')
 const arrow=$('mapArrow'),friend=$('mapMiya'),title=$('mapTitle')
 const charts=[
  {x:116,z:100,scale:3.68,h:208,art:$('islandChart'),
   // Place, label, label centre and corresponding stop in Miya's walking graph.
   labels:[[9,'山顶',55,21,10],[8,'后院',146,36,8],[10,'菜园',37,59,9],[2,'木屋',35,93,1],
    [1,'庭院',46,136,0],[13,'樱花树',103,131,2],[14,'沙滩',119,180,3],[11,'花房',215,58,11],[12,'秋千',219,111,12],[6,'码头',194,155,4],[7,'浅海',196,191,null]]},
  {x:180,z:126,scale:16,h:156,art:$('houseChart'),
   labels:[[8,'后院',147,12,8],[5,'厨房',42,74,5,'food'],[2,'客厅',111,68,1,'vinyl'],
    [3,'书房',204,41,6,'backpack'],[4,'卧室',204,89,7,'wardrobe'],[1,'庭院',116,138,0]]}
 ]
 let indoors,plan,folded,lastPlace,following,goal
 const poses=new WeakMap()
 for(const chart of charts){
  chart.art.addEventListener('click',e=>{
   if(!miya.active||e.target.closest('button')||busyView()||meal||route||record||placing||miya.fitting)return
   const rect=chart.art.querySelector('svg').getBoundingClientRect()
   const x=((e.clientX-rect.left)*252/rect.width-chart.x)/chart.scale
   const z=((e.clientY-rect.top)*chart.h/rect.height-chart.z)/chart.scale
   keys.clear();cancelRoutine()
   if(!requestWalk(x,z))toast('请选择地图上可以步行到达的位置')
   canvas.focus()
  })
  for(const [id,name,x,y,stop,icon] of chart.labels){
   const button=document.createElement('button')
   button.dataset.place=id
   button.style.left=x+'px';button.style.top=y+'px'
   button.innerHTML=(icon?activityIcon(icon):'')+name
   button.onclick=()=>{
    if(miya.active){
     if(stop===null||busyView()||meal||route||record||placing||miya.fitting)return
     keys.clear();cancelRoutine();visitStop(stop)
    }
    else {
     // Choosing a room while already indoors should restore the floor plan too.
     plan=id>=2&&id<=5
     switchPlace(id)
     draw()
     startLook()
    }
    canvas.focus()
   }
   chart.art.append(button)
  }
 }
 function draw(){
  body.hidden=folded
  fold.title=(folded?'展开':'收起')+'地图 ('+keyLabel(keyCode('map'))+')'
  fold.setAttribute('aria-label',fold.title)
  fold.classList.toggle('compact',folded)
  layer.hidden=folded;title.hidden=folded
  layer.textContent=plan?'全岛':'木屋'
  layer.title='查看'+layer.textContent+'地图'
  title.textContent=miya.active?'带 Miya 去…':plan?'木屋导览':'全岛导览'
  charts.forEach((chart,i)=>{
   chart.art.hidden=i!==Number(plan)
   const buttons=chart.art.querySelectorAll('button')
   chart.labels.forEach(([id,name,,,stop],j)=>{
    const b=buttons[j]
    b.disabled=miya.active&&stop===null
    b.title=b.disabled?'切到全景后可进入潜水活动':(miya.active?'带 Miya 去':'前往')+(names[id]||name)
    b.setAttribute('aria-label',b.title)
    b.classList.toggle('here',id===(indoors&&!plan?2:place))
    b.classList.toggle('destination',miya.active&&miya.goal===stop)
   })
  })
 }
 function toggle(){folded=!folded;draw()}
 fold.onclick=toggle
 layer.onclick=()=>{plan=!plan;draw()}
 addEventListener('keydown',e=>{
  if(systemIsOpen())return
  if(keyIs(e,'map')&&!e.repeat&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.target.matches('input,select,textarea')&&
     !busyView()&&!meal&&!record&&!route&&!miya.fitting&&!open){
   if(entryLook||lockedLook||actionMode()){endEntryLook();cleanUI(false);folded=false;draw();canvas.focus()}
   else toggle()
  }
 })
 function mark(el,p,visible,angle){
  const chart=charts[+plan],x=chart.x+p.x*chart.scale,y=chart.z+p.z*chart.scale
  const hide=!visible||x<0||x>252||y<0||y>chart.h
  if(el.hidden!==hide)el.hidden=hide
  if(hide)return
  const pose='translate('+x.toFixed(1)+'px,'+y.toFixed(1)+'px) rotate('+angle.toFixed(3)+'rad)'
  if(poses.get(el)!==pose){el.style.transform=pose;poses.set(el,pose)}
 }
 return ()=>{
  if(lastPlace!==place||following!==miya.active||goal!==miya.goal){
   const room=place>=2&&place<=5
   if(room!==indoors||place!==lastPlace&&place===0)plan=room
   if(place!==lastPlace&&(!place||!lastPlace))folded=!place
   indoors=room;lastPlace=place;following=miya.active;goal=miya.goal
   draw()
  }
  if(folded)return
  mark(arrow,eyes,walking,miya.active?-miya.angle:-yaw)
  mark(friend,resident,!miya.active&&(!walking||hypot(resident.x-eyes.x,resident.z-eyes.z)*charts[+plan].scale>12),0)
 }
}

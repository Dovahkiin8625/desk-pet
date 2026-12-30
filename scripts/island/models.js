// 量化网格模型（assets/food、assets/props、assets/backpack/trinkets）：按需读取，同一个 id 只取一次。
const binModels=new Map()
function readBinMesh(buf){
  const headLen=new DataView(buf).getUint32(0,true)
  const head=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,4,headLen)))
  const body=4+headLen,n=head.verts
  const quant=new Uint16Array(buf,body+head.pos,n*3)
  const packed=new Int8Array(buf,body+head.nrm,n*3)
  const texel=new Uint16Array(buf,body+head.uv,n*2)
  const position=new Float32Array(n*3),normal=new Float32Array(n*3),uv=new Float32Array(n*2)
  for(let i=0;i<n;i++){
    for(let k=0;k<3;k++){
      position[i*3+k]=head.min[k]+quant[i*3+k]/65535*head.size[k]
      normal[i*3+k]=packed[i*3+k]/127
    }
    uv[i*2]=texel[i*2]/65535
    uv[i*2+1]=texel[i*2+1]/65535
  }
  return {position,normal,uv,index:new Uint16Array(buf,body+head.idx,head.tris*3)}
}
function loadBinModel(dir,id){
  let job=binModels.get(dir+id)
  if(!job){
    const base=dir+id
    job=Promise.all([
      fetch(base+'.bin').then(r=>{if(!r.ok)throw Error('模型没读到');return r.arrayBuffer()}),
      new Promise((ok,fail)=>new T.TextureLoader().load(base+'.webp',ok,undefined,fail))
    ]).then(([buf,map])=>{
      const mesh=readBinMesh(buf),geo=new T.BufferGeometry()
      geo.setAttribute('position',new T.BufferAttribute(mesh.position,3))
      geo.setAttribute('normal',new T.BufferAttribute(mesh.normal,3))
      geo.setAttribute('uv',new T.BufferAttribute(mesh.uv,2))
      geo.setIndex(new T.BufferAttribute(mesh.index,1))
      map.flipY=false;map.colorSpace=T.SRGBColorSpace
      const material=new T.MeshLambertMaterial({map,emissive:0xffffff,emissiveMap:map,emissiveIntensity:.2})
      material.onBeforeCompile=prepareLambert
      const model=new T.Mesh(geo,material)
      model.receiveShadow=true
      return model
    })
    job.catch(()=>{if(binModels.get(dir+id)===job)binModels.delete(dir+id)})
    binModels.set(dir+id,job)
  }
  return job
}
function binMesh(dir,id){return loadBinModel(dir,id).then(model=>model.clone())}
function foodMesh(id){return binMesh('/assets/food/models/',id)}
function propMesh(id){return binMesh('/assets/props/models/',id)}
function trinketMesh(id){return binMesh('/assets/backpack/trinkets/models/',id)}

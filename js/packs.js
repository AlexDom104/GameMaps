const Packs = (() => {
  const db = new Promise((resolve,reject)=>{
    const req=indexedDB.open("gamemaps-packs",1);
    req.onupgradeneeded=()=>req.result.createObjectStore("maps");
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
  });
  async function query(method,...args) {
    const conn=await db;
    return new Promise((resolve,reject)=>{
      const tx=conn.transaction("maps",method==="get"||method==="getAllKeys"?"readonly":"readwrite");
      const req=tx.objectStore("maps")[method](...args);
      tx.oncomplete=()=>resolve(req.result);
      tx.onabort=()=>reject(tx.error);
    });
  }
  // Paquetes ZIP de GameMaps sin compresión adicional. Indexar sin descomprimir.
  function index(buffer) {
    const view=new DataView(buffer), decoder=new TextDecoder(), files=new Map();
    let i=0;
    while(view.getUint32(i,true)===0x04034b50){
      if(view.getUint16(i+8,true)!==0) throw Error("Formato no compatible");
      const size=view.getUint32(i+18,true), n=view.getUint16(i+26,true);
      const path=decoder.decode(new Uint8Array(buffer,i+30,n));
      const start=i+30+n+view.getUint16(i+28,true);
      i=start+size;
      files.set(path,[start,i]);
    }
    return files;
  }
  async function save(blob) {
    const buffer=await blob.arrayBuffer();
    const digest=await crypto.subtle.digest("SHA-256",buffer);
    const hash=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("").toUpperCase();
    const pack=PACKAGES.find(p=>p.sha===hash);
    if(!pack) throw Error("El ZIP no corresponde a esta edición de GameMaps.");
    await query("put",blob,pack.id);
    return pack.name;
  }
  let current, files, single;
  async function load(id){
    if(single)URL.revokeObjectURL(single);
    single=null;
    current=await query("get",id);
    files=current?index(await current.arrayBuffer()):null;
  }
  function url(path){
    const range=files.get(path);
    if(!range)throw Error("Falta "+path);
    return URL.createObjectURL(current.slice(...range,path.endsWith(".jpg")?"image/jpeg":"image/webp"));
  }
  function tiles(template,options){
    if(!files)return L.tileLayer(template,options);
    const layer=L.tileLayer(template,options);
    layer.getTileUrl=function(coords){
      return url(L.Util.template(template.split("/").slice(2).join("/"),{x:coords.x,y:coords.y,z:this._getZoomForUrl()}));
    };
    layer.on("tileunload",e=>URL.revokeObjectURL(e.tile.src));
    return layer;
  }
  return {save,load,tiles,has:()=>!!files,image:()=>single=url("map.jpg"),
    ids:()=>query("getAllKeys"),remove:id=>query("delete",id)};
})();
let installPrompt;
const installer=document.getElementById("install");
installer.hidden=location.protocol==="file:"||matchMedia("(display-mode: standalone)").matches;
window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();installPrompt=e;});
window.addEventListener("appinstalled",()=>installer.hidden=true);
installer.onclick=async()=>{
  if(!installPrompt)return alert("Abre el menú del navegador y elige Instalar aplicación o Añadir a pantalla de inicio. Se necesita HTTPS o localhost y un navegador compatible.");
  await installPrompt.prompt();
  installPrompt=null;
};

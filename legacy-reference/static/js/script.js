(()=>{const MAX_SIDE=2048;const $=id=>document.getElementById(id);
const uploadInput=$("uploadInput"),addImageBtn=$("addImageBtn"),canvas=$("photoCanvas"),ctx=canvas.getContext("2d"),maskCanvas=$("maskCanvas"),maskCtx=maskCanvas.getContext("2d");
const statusOverlay=$("statusOverlay"),statusText=$("statusText"),menuAutoBtn=$("menuAutoBtn"),menuManualBtn=$("menuManualBtn"),menuEraseBtn=$("menuEraseBtn");
const mirrorBtn=$("mirrorBtn"),rotateBtn=$("rotateBtn"),compareBtn=$("compareBtn"),resetBtn=$("resetBtn"),downloadBtn=$("downloadBtn");
const beautyBtn=$("beautyBtn"),trueLifeBtn=$("trueLifeBtn"),autoWbBtn=$("autoWbBtn");
const brightnessInput=$("brightness"),contrastInput=$("contrast"),saturationInput=$("saturation");
const brightnessVal=$("brightnessVal"),contrastVal=$("contrastVal"),saturationVal=$("saturationVal");
const pathWidthInput=$("pathWidthInput"),pathWidthVal=$("pathWidthVal"),clearMaskBtn=$("clearMaskBtn"),applyEraseBtn=$("applyEraseBtn");
let baseImage=null,pristineImage=null,presetCache={beauty:null,truelife:null,autowb:null},activePreset=null;
let rotationDeg=0,isMirrored=false,isComparing=false,isTransparentMode=false,initialTransparentMode=false;
let pristineRotationDeg=0,pristineMirrored=false;
let originalFileName="hasil-edit",isBusy=false;
let currentMaskImage=null,outlineAnimId=null,dashOffset=0;
let guideCanvas=document.createElement("canvas"),guideCtx=guideCanvas.getContext("2d");
let isDrawingGuide=false,hasGuideStroke=false,activeStrokePoints=[];
let cachedMaskFill=null,cachedMaskEdge=null,cachedMaskW=0,cachedMaskH=0;
const PRESETS={
beauty:{btn:beautyBtn,url:"/api/beauty-aplus",def:"💎 Beauty Natural (A+)",act:"💎 Beauty (A+)",msg:"Menyempurnakan foto (A+)..."},
truelife:{btn:trueLifeBtn,url:"/api/true-to-life",def:"✨ Mode Mata Nyata",act:"✨ Mata Nyata",msg:"Menerapkan Mode Mata Nyata..."},
autowb:{btn:autoWbBtn,url:"/api/auto-wb",def:"☀️ Koreksi Lampu",act:"☀️ Koreksi Lampu",msg:"Menyeimbangkan suhu warna..."}
};
const setStatus=(m,v=true)=>{statusText.textContent=m;statusOverlay.style.display=v?"flex":"none"};
const stopAnim=()=>{if(outlineAnimId){cancelAnimationFrame(outlineAnimId);outlineAnimId=null}};
const clearMaskCache=()=>{cachedMaskFill=null;cachedMaskEdge=null;cachedMaskW=0;cachedMaskH=0};
const clearSelection=()=>{
stopAnim();
clearMaskCache();
currentMaskImage=null;
isDrawingGuide=false;
hasGuideStroke=false;
activeStrokePoints=[];
guideCanvas.width=maskCanvas.width;guideCanvas.height=maskCanvas.height;
guideCtx.clearRect(0,0,guideCanvas.width,guideCanvas.height);
maskCtx.clearRect(0,0,maskCanvas.width,maskCanvas.height);
clearMaskBtn.disabled=true;
applyEraseBtn.disabled=true;
};
const closeDrawers=()=>{
document.querySelectorAll(".floating-drawer").forEach(d=>d.classList.add("hidden"));
document.querySelectorAll("[data-drawer]").forEach(b=>b.classList.remove("active-tab"));
maskCanvas.classList.remove("tap-select-active");
};
document.querySelectorAll("[data-drawer]").forEach(btn=>btn.addEventListener("click",()=>{
if(btn.disabled)return;
const id=btn.getAttribute("data-drawer"),dr=$(id),open=!dr.classList.contains("hidden");
closeDrawers();
if(!open){
dr.classList.remove("hidden");
btn.classList.add("active-tab");
if(id==="eraseDrawer"){syncMask();syncGuideCanvas();maskCanvas.classList.add("tap-select-active")}
}
}));
document.querySelectorAll("[data-close]").forEach(b=>b.addEventListener("click",closeDrawers));
const updatePresetUI=()=>Object.entries(PRESETS).forEach(([k,c])=>{
c.btn.classList.toggle("active",activePreset===k);
c.btn.textContent=activePreset===k?c.act:c.def;
});
const setEnabled=en=>{
const act=en&&!isBusy;
[menuAutoBtn,menuManualBtn,menuEraseBtn,mirrorBtn,rotateBtn,compareBtn,resetBtn,downloadBtn,beautyBtn,trueLifeBtn,autoWbBtn,brightnessInput,contrastInput,saturationInput,pathWidthInput].forEach(e=>e.disabled=!act);
const hs=act&&Boolean(currentMaskImage);
clearMaskBtn.disabled=!(act&&(hasGuideStroke||currentMaskImage));
applyEraseBtn.disabled=!hs;
addImageBtn.disabled=isBusy;
};
const setBusy=(b,m="")=>{
isBusy=b;
setEnabled(Boolean(baseImage));
if(b)setStatus(m||"Memproses...",true);
else if(baseImage)setStatus("",false);
};
const resetSliders=()=>{brightnessInput.value=100;contrastInput.value=100;saturationInput.value=100;updateLabels()};
const updateLabels=()=>{brightnessVal.textContent=brightnessInput.value+"%";contrastVal.textContent=contrastInput.value+"%";saturationVal.textContent=saturationInput.value+"%"};
const syncMask=()=>{if(maskCanvas.width!==canvas.width||maskCanvas.height!==canvas.height){maskCanvas.width=canvas.width;maskCanvas.height=canvas.height;}};
const syncGuideCanvas=()=>{if(guideCanvas.width!==canvas.width||guideCanvas.height!==canvas.height){guideCanvas.width=canvas.width;guideCanvas.height=canvas.height;guideCtx=guideCanvas.getContext("2d");hasGuideStroke=false;}};
function renderCanvas(){
if(!baseImage)return;
const img=isComparing?pristineImage:(activePreset&&presetCache[activePreset]?presetCache[activePreset]:baseImage);
const curRot=isComparing?pristineRotationDeg:rotationDeg;
const curMir=isComparing?pristineMirrored:isMirrored;
const sw=img.naturalWidth||img.width,sh=img.naturalHeight||img.height,r90=curRot===90||curRot===270;
canvas.width=r90?sh:sw;
canvas.height=r90?sw:sh;
ctx.save();
ctx.clearRect(0,0,canvas.width,canvas.height);
ctx.translate(canvas.width/2,canvas.height/2);
ctx.rotate(curRot*Math.PI/180);
if(curMir)ctx.scale(-1,1);
if(!isComparing){
ctx.filter=`brightness(${brightnessInput.value}%) contrast(${contrastInput.value}%) saturate(${saturationInput.value}%)`;
}else{
ctx.filter="none";
}
ctx.drawImage(img,-sw/2,-sh/2,sw,sh);
ctx.restore();
syncMask();
syncGuideCanvas();
}
function buildMaskLayers(w,h){
const t1=document.createElement("canvas");t1.width=w;t1.height=h;
const c1=t1.getContext("2d");
c1.drawImage(currentMaskImage,0,0,w,h);
c1.globalCompositeOperation="source-in";
c1.fillStyle="rgba(16,185,129,0.22)";
c1.fillRect(0,0,w,h);
const t2=document.createElement("canvas");t2.width=w;t2.height=h;
const c2=t2.getContext("2d");
const th=Math.max(2,Math.round(Math.max(w,h)/420));
c2.drawImage(currentMaskImage,-th,0,w,h);
c2.drawImage(currentMaskImage,th,0,w,h);
c2.drawImage(currentMaskImage,0,-th,w,h);
c2.drawImage(currentMaskImage,0,th,w,h);
c2.globalCompositeOperation="destination-out";
c2.drawImage(currentMaskImage,0,0,w,h);
c2.globalCompositeOperation="source-in";
c2.fillStyle="rgb(52,211,153)";
c2.fillRect(0,0,w,h);
cachedMaskFill=t1;
cachedMaskEdge=t2;
cachedMaskW=w;
cachedMaskH=h;
}
function drawOutline(){
if(!currentMaskImage)return;
const w=maskCanvas.width,h=maskCanvas.height;
if(!cachedMaskFill||!cachedMaskEdge||cachedMaskW!==w||cachedMaskH!==h){
buildMaskLayers(w,h);
}
maskCtx.clearRect(0,0,w,h);
maskCtx.drawImage(cachedMaskFill,0,0);
maskCtx.save();
maskCtx.globalAlpha=Number((0.75+0.25*Math.sin(dashOffset*0.12)).toFixed(2));
maskCtx.shadowColor="rgba(0,0,0,0.9)";
maskCtx.shadowBlur=4;
maskCtx.drawImage(cachedMaskEdge,0,0);
maskCtx.restore();
dashOffset++;
outlineAnimId=requestAnimationFrame(drawOutline);
}
const loadBlob=(blob,name)=>new Promise((res,rej)=>{
const u=URL.createObjectURL(blob),img=new Image();
img.onload=()=>{
URL.revokeObjectURL(u);
let tw=img.naturalWidth,th=img.naturalHeight,mx=Math.max(tw,th);
const outType=(blob.type==="image/png")?"image/png":"image/jpeg";
const quality=outType==="image/png"?undefined:0.96;
if(mx>MAX_SIDE){const r=MAX_SIDE/mx;tw=Math.round(tw*r);th=Math.round(th*r)}
if(tw!==img.naturalWidth||outType==="image/png"){
const c=document.createElement("canvas");c.width=tw;c.height=th;
c.getContext("2d").drawImage(img,0,0,tw,th);
const ri=new Image();
ri.onload=()=>res(ri);
ri.onerror=rej;
ri.src=c.toDataURL(outType,quality);
}else res(img);
};
img.onerror=()=>{URL.revokeObjectURL(u);rej(new Error("Gagal baca gambar"))};
if(name)originalFileName=name;
img.src=u;
});
const toBlob=(el,type="image/jpeg",q=0.96,fillBg=null)=>new Promise((res,rej)=>{
let c=el;
if(!(el instanceof HTMLCanvasElement)||fillBg){
c=document.createElement("canvas");
c.width=el.naturalWidth||el.width;
c.height=el.naturalHeight||el.height;
const cx=c.getContext("2d");
if(fillBg){
cx.fillStyle=fillBg;
cx.fillRect(0,0,c.width,c.height);
}
cx.drawImage(el,0,0);
}
c.toBlob(b=>b?res(b):rej(new Error("Gagal konversi")),type,q);
});
const applyAlphaFromBase=(enhancedImg,alphaSource)=>new Promise((res,rej)=>{
const w=enhancedImg.naturalWidth||enhancedImg.width;
const h=enhancedImg.naturalHeight||enhancedImg.height;
const c=document.createElement("canvas");c.width=w;c.height=h;
const cx=c.getContext("2d");
cx.drawImage(enhancedImg,0,0,w,h);
cx.globalCompositeOperation="destination-in";
cx.drawImage(alphaSource,0,0,w,h);
const out=new Image();
out.onload=()=>res(out);
out.onerror=rej;
out.src=c.toDataURL("image/png");
});
async function togglePreset(k){
if(!baseImage||isBusy)return;
if(activePreset===k){activePreset=null;updatePresetUI();renderCanvas();return}
if(presetCache[k]){activePreset=k;updatePresetUI();renderCanvas();return}
const c=PRESETS[k];
setBusy(true,c.msg);
try{
const fd=new FormData();
const bgFill=isTransparentMode?"#808080":null;
fd.append("file",await toBlob(baseImage,"image/jpeg",0.96,bgFill),"img.jpg");
const r=await fetch(c.url,{method:"POST",body:fd});
if(!r.ok)throw new Error("HTTP "+r.status);
let processedImg=await loadBlob(await r.blob());
if(isTransparentMode){
processedImg=await applyAlphaFromBase(processedImg,baseImage);
}
presetCache[k]=processedImg;
activePreset=k;
updatePresetUI();
setBusy(false);
renderCanvas();
}catch(e){
setBusy(false);
setStatus(e.message,true);
setTimeout(()=>{if(baseImage&&!isBusy)setStatus("",false)},2500);
}
}
addImageBtn.addEventListener("click",()=>{if(!isBusy)uploadInput.click()});
uploadInput.addEventListener("change",async e=>{
const f=e.target.files&&e.target.files[0];
if(!f)return;
closeDrawers();
clearSelection();
setBusy(true,"Memuat foto...");
try{
const cleanName=f.name.replace(/.[^/.]+$/,"").replace(/(-rockypos)+$/i,"")||"hasil-edit";
const ld=await loadBlob(f,cleanName);
pristineImage=ld;
baseImage=ld;
presetCache={beauty:null,truelife:null,autowb:null};
activePreset=null;
rotationDeg=0;
isMirrored=false;
pristineRotationDeg=0;
pristineMirrored=false;
initialTransparentMode=f.type==="image/png";
isTransparentMode=initialTransparentMode;
mirrorBtn.classList.remove("active-tab");
updatePresetUI();
resetSliders();
setBusy(false);
renderCanvas();
}catch(err){
setBusy(false);
setStatus(err.message,true);
}finally{
uploadInput.value="";
}
});
beautyBtn.addEventListener("click",()=>togglePreset("beauty"));
trueLifeBtn.addEventListener("click",()=>togglePreset("truelife"));
autoWbBtn.addEventListener("click",()=>togglePreset("autowb"));
mirrorBtn.addEventListener("click",()=>{
if(!baseImage||isBusy)return;
isMirrored=!isMirrored;
mirrorBtn.classList.toggle("active-tab",isMirrored);
clearSelection();
renderCanvas();
});
rotateBtn.addEventListener("click",()=>{
if(!baseImage||isBusy)return;
rotationDeg=(rotationDeg+90)%360;
clearSelection();
renderCanvas();
});
function canvasPoint(e){
const rc=maskCanvas.getBoundingClientRect();
return {x:(e.clientX-rc.left)*(maskCanvas.width/rc.width),y:(e.clientY-rc.top)*(maskCanvas.height/rc.height)};
}
function paintGuideSegment(ctx2,points,color,width){
if(points.length<1)return;
ctx2.save();ctx2.lineCap="round";ctx2.lineJoin="round";ctx2.strokeStyle=color;ctx2.fillStyle=color;ctx2.lineWidth=width;
if(points.length===1){ctx2.beginPath();ctx2.arc(points[0].x,points[0].y,width/2,0,Math.PI*2);ctx2.fill();}
else{ctx2.beginPath();ctx2.moveTo(points[0].x,points[0].y);for(let i=1;i<points.length;i++)ctx2.lineTo(points[i].x,points[i].y);ctx2.stroke();}
ctx2.restore();
}
async function requestGuidedMask(){
if(!baseImage||isBusy||!hasGuideStroke)return;
stopAnim();clearMaskCache();currentMaskImage=null;
setBusy(true,"AI membaca garis petunjuk dan memisahkan background...");
try{
const fd=new FormData();
fd.append("file",await toBlob(canvas,"image/png",1),"photo.png");
fd.append("guide",await toBlob(guideCanvas,"image/png",1),"guide.png");
const r=await fetch("/api/guided-select",{method:"POST",body:fd});
if(!r.ok){let msg="HTTP "+r.status;try{const j=await r.json();if(j.error)msg=j.error;}catch(_){}throw new Error(msg);}
currentMaskImage=await loadBlob(new Blob([await r.blob()],{type:"image/png"}));
setBusy(false);drawOutline();setEnabled(Boolean(baseImage));
}catch(err){setBusy(false);setStatus(err.message||"Gagal memproses garis petunjuk.",true);setEnabled(Boolean(baseImage));}
}
maskCanvas.addEventListener("pointerdown",e=>{
if(!baseImage||isBusy||!maskCanvas.classList.contains("tap-select-active"))return;
e.preventDefault();maskCanvas.setPointerCapture(e.pointerId);isDrawingGuide=true;activeStrokePoints=[canvasPoint(e)];
currentMaskImage=null;stopAnim();clearMaskCache();
const w=Number(pathWidthInput.value);paintGuideSegment(guideCtx,activeStrokePoints,"#ffffff",w);paintGuideSegment(maskCtx,activeStrokePoints,"#ff3b5c",w);
hasGuideStroke=true;clearMaskBtn.disabled=false;applyEraseBtn.disabled=true;
});
maskCanvas.addEventListener("pointermove",e=>{
if(!isDrawingGuide)return;e.preventDefault();const p=canvasPoint(e),prev=activeStrokePoints[activeStrokePoints.length-1];
if(Math.hypot(p.x-prev.x,p.y-prev.y)<1.5)return;activeStrokePoints.push(p);
const w=Number(pathWidthInput.value);paintGuideSegment(guideCtx,[prev,p],"#ffffff",w);paintGuideSegment(maskCtx,[prev,p],"#ff3b5c",w);
});
async function finishGuideStroke(e){
if(!isDrawingGuide)return;isDrawingGuide=false;activeStrokePoints=[];if(e&&maskCanvas.hasPointerCapture(e.pointerId))maskCanvas.releasePointerCapture(e.pointerId);
await requestGuidedMask();
}
maskCanvas.addEventListener("pointerup",finishGuideStroke);
maskCanvas.addEventListener("pointercancel",finishGuideStroke);
pathWidthInput.addEventListener("input",()=>{pathWidthVal.textContent=pathWidthInput.value+" px";});
clearMaskBtn.addEventListener("click",()=>{clearSelection();syncGuideCanvas();setEnabled(Boolean(baseImage));});
applyEraseBtn.addEventListener("click",async()=>{
if(!baseImage||isBusy||!currentMaskImage)return;
setBusy(true,"Menghapus background menjadi transparan...");
try{
const fd=new FormData();
fd.append("file",await toBlob(canvas,"image/png",1),"s.png");
fd.append("mask",await toBlob(currentMaskImage,"image/png",1,"#000000"),"m.png");
const r=await fetch("/api/remove-object",{method:"POST",body:fd});
if(!r.ok)throw new Error("HTTP "+r.status);
const outBlob=await r.blob();
baseImage=await loadBlob(new Blob([outBlob],{type:"image/png"}));
pristineRotationDeg=rotationDeg;
pristineMirrored=isMirrored;
presetCache={beauty:null,truelife:null,autowb:null};
activePreset=null;
rotationDeg=0;
isMirrored=false;
isTransparentMode=true;
mirrorBtn.classList.remove("active-tab");
clearSelection();
updatePresetUI();
resetSliders();
closeDrawers();
setBusy(false);
renderCanvas();
}catch(e){
setBusy(false);
setStatus(e.message,true);
setTimeout(()=>{if(baseImage&&!isBusy)setStatus("",false)},2500);
}
});
const sComp=()=>{if(!pristineImage||isBusy)return;isComparing=true;maskCanvas.style.opacity="0";renderCanvas()};
const eComp=()=>{if(!isComparing)return;isComparing=false;maskCanvas.style.opacity="1";renderCanvas()};
compareBtn.addEventListener("pointerdown",sComp);
compareBtn.addEventListener("pointerup",eComp);
compareBtn.addEventListener("pointerleave",eComp);
compareBtn.addEventListener("pointercancel",eComp);
resetBtn.addEventListener("click",()=>{
if(!pristineImage||isBusy)return;
baseImage=pristineImage;
presetCache={beauty:null,truelife:null,autowb:null};
activePreset=null;
rotationDeg=0;
isMirrored=false;
pristineRotationDeg=0;
pristineMirrored=false;
isTransparentMode=initialTransparentMode;
mirrorBtn.classList.remove("active-tab");
clearSelection();
updatePresetUI();
resetSliders();
closeDrawers();
renderCanvas();
setStatus("",false);
});
[brightnessInput,contrastInput,saturationInput].forEach(s=>s.addEventListener("input",()=>{updateLabels();renderCanvas()}));
downloadBtn.addEventListener("click",()=>{
if(!baseImage||isBusy)return;
isComparing=false;
renderCanvas();
const a=document.createElement("a");
if(isTransparentMode){
a.download=originalFileName+"-rockypos.png";
a.href=canvas.toDataURL("image/png");
}else{
a.download=originalFileName+"-rockypos.jpg";
a.href=canvas.toDataURL("image/jpeg",0.95);
}
a.click();
});
updateLabels();
pathWidthVal.textContent=pathWidthInput.value+" px";
setEnabled(false);
})();

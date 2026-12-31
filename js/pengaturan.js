// Penyempurnaan lanjutan antarmuka Obrol.
document.head.insertAdjacentHTML('beforeend', `<style>
#prof{display:none!important}
#settingspage{position:fixed;inset:0;z-index:10;background:var(--bg);display:flex;flex-direction:column;overflow:auto}
#settingspage header{position:sticky;top:0;z-index:1}
#settingspage .settinggroup{padding:14px 16px;border-bottom:1px solid var(--line)}
#settingspage .settinggroup h3{font-size:14px;color:var(--muted);font-weight:600;margin:0 0 10px}
#settingspage .settinggroup button{width:100%;justify-content:flex-start;background:transparent;border-radius:12px;padding:13px 8px}
#profilepage .member{display:flex;align-items:center;gap:10px}
#profilepage .member .ava{width:42px;height:42px;font-size:16px}
#profilepage .member .membername{flex:1}
#profilepage .member .memberrole{font-size:11px;color:#168be0;font-weight:700}
.adminmark{display:inline-flex;align-items:center;gap:4px;color:#168be0;font-size:12px;font-weight:700;margin-left:6px}
.adminmark svg{width:16px;height:16px;fill:#168be0;stroke:#fff;stroke-width:1.6}
#stories .storyplus{width:100%;justify-content:flex-start;border-radius:14px;padding:14px;background:var(--soft)}
.msg.swiping{transition:none}
.msg.swipe-reply{transform:translateX(42px);transition:transform .22s cubic-bezier(.2,.8,.2,1),box-shadow .22s}
.typingwave{display:inline-flex;gap:3px;align-items:center;height:15px;margin-left:5px;vertical-align:middle}
.typingwave i{width:5px;height:5px;border-radius:50%;background:currentColor;animation:typingbounce .85s infinite ease-in-out}
.typingwave i:nth-child(2){animation-delay:.14s}.typingwave i:nth-child(3){animation-delay:.28s}
@keyframes typingbounce{0%,60%,100%{transform:translateY(0);opacity:.5}30%{transform:translateY(-5px);opacity:1}}
#bar{position:relative;z-index:3}
#room{height:100dvh;min-height:0}
#cameraHold{touch-action:none}
#cameraHold.recording{background:#d92d45;color:white;box-shadow:0 0 0 5px #d92d4533}
@media(max-width:640px){#room{height:var(--app-height,100dvh)}}
</style>`);
const settingsPage=el('section');settingsPage.id='settingspage';settingsPage.hidden=true;document.body.append(settingsPage);
function openSettings(){
 const top=el('header');top.append(isiIkon(btn('',()=>settingsPage.hidden=true),'back'),el('b','','Pengaturan'));
 const profile=btn('Profil dan foto',()=>{settingsPage.hidden=true;$('prof').click();});
 const display=btn('Tampilan dan wallpaper',()=>{settingsPage.hidden=true;lookMenu();});
 const privacy=btn('Privasi dan terakhir dilihat',()=>{settingsPage.hidden=true;modal(el('b','','Privasi'),seenRow);});
 const notifications=btn('Notifikasi dan suara',()=>{settingsPage.hidden=true;modal(el('b','','Notifikasi dan suara'),...Array.from(profileForm.querySelectorAll('.opt')));});
 const stickers=btn('Stiker',()=>{settingsPage.hidden=true;$('stk').click();});
 const group=(title,...items)=>{const d=el('div','settinggroup');d.append(el('h3','',title),...items);return d;};
 settingsPage.replaceChildren(top,group('AKUN',profile,privacy),group('CHAT',display,stickers),group('NOTIFIKASI',notifications));settingsPage.hidden=false;
}
toggleMore=function(){
 moremenu.replaceChildren();
 const add=(label,fn)=>moremenu.append(btn(label,()=>{closeMore();fn();}));
 if(!$('room').hidden&&other){
  if(!groups.has(other))add(saved.has(other)?'Edit kontak':'Simpan kontak',()=>$('save').click());
  add('Cari pesan di chat ini',()=>search(other));add('Info '+(groups.has(other)?'grup':'kontak'),()=>openProfile(other));add('Media, tautan, dan dokumen',()=>search(other));
 }else{add('Cari pesan',()=>search(null));add('Profil saya',()=>$('prof').click());add('Pengaturan',openSettings);}
 moremenu.hidden=false;
};
const oldOpenProfile=openProfile;
openProfile=async id=>{
 if(!groups.has(id))return oldOpenProfile(id);
 const g=groups.get(id);await loadNames(g.members.map(m=>m.user_id));
 const top=el('header'),back=isiIkon(btn('',closeProfile),'back');back.setAttribute('aria-label','Kembali');back.style.cssText='background:none;color:white;padding:0 10px';top.append(back,el('b','','Info grup'));
 const hero=el('div','profilehero');hero.append(ava(id),el('b','',g.name),el('span','',g.members.length+' anggota'));
 const body=el('div','profiledata'),members=el('div','info');members.append(el('small','','Anggota'));
 for(const m of g.members){
  const line=el('div','member'),name=el('span','membername',m.user_id===me?'Kamu':names[m.user_id]||'Pengguna');line.append(ava(m.user_id),name);
  if(m.admin){const role=el('span','memberrole','Admin');role.insertAdjacentHTML('beforeend',' <span class="adminmark" aria-label="Admin terverifikasi"><svg viewBox="0 0 20 20"><path d="M10 1.5l2.4 1.2 2.7-.1 1.1 2.5 2 1.8-.7 2.6.7 2.6-2 1.8-1.1 2.5-2.7-.1L10 17.5l-2.4-1.2-2.7.1-1.1-2.5-2-1.8.7-2.6-.7-2.6 2-1.8 1.1-2.5 2.7.1z"/><path d="M6.2 10l2.4 2.4 5.2-5.1" fill="none"/></svg></span>');line.append(role);}
  members.append(line);
 }
 body.append(members);profilePage.replaceChildren(top,hero,body);profilePage.hidden=false;
};
// Story composer: jenis foto, video, teks, tautan.
async function createStory(kind){
 $('mdlg').close();const caption=Object.assign(el('textarea'),{placeholder:kind==='text'?'Tulis status kamu…':'Keterangan (opsional)',maxLength:700});
 const url=Object.assign(el('input'),{type:'url',placeholder:'https://contoh.com'}),file=Object.assign(el('input'),{type:'file',accept:kind==='video'?'video/*':'image/*'});
 const save=btn('Bagikan status',async()=>{
  let path=null,type=kind,text=caption.value.trim();
  if(kind==='photo'||kind==='video'){const f=file.files[0];if(!f)return toast('Pilih media terlebih dahulu.');if(f.size>25*1024*1024)return toast('Ukuran maksimal 25 MB.');path=await put('story',f);if(!path)return;type=kind==='photo'?'image':'video';}
  else if(kind==='link'){if(!url.value.trim())return toast('Masukkan tautan.');try{new URL(url.value)}catch{return toast('Tautan tidak valid.');}text=url.value.trim()+(text?'\n'+text:'');}
  else if(!text)return toast('Tulis status terlebih dahulu.');
  const {error}=await db.from('stories').insert({path,type,caption:text});
  if(error){if(path)await db.storage.from('media').remove([path]);return toast('Status belum bisa disimpan: '+error.message);}
  $('mdlg').close();toast('Status dibagikan.',false);loadStories();
 },'go');
 const nodes=[el('b','','Status '+({photo:'foto',video:'video',text:'teks',link:'tautan'}[kind]))];
 if(kind==='photo'||kind==='video')nodes.push(file,caption);else if(kind==='link')nodes.push(url,caption);else nodes.push(caption);
 modal(...nodes,save);
}
const oldLoadStories=loadStories;
loadStories=async()=>{await oldLoadStories();$('stories').querySelector('label.file')?.remove();$('stories').prepend(isiIkon(btn('',()=>menu([['Foto',()=>createStory('photo')],['Video',()=>createStory('video')],['Teks',()=>createStory('text')],['Link',()=>createStory('link')]]),'storyplus'),'plus','Buat status'));};
// Rekam video pendek dengan tekan-tahan tombol kamera.
const camera=isiIkon(btn('',()=>toast('Tekan dan tahan untuk merekam video.')),'camera');camera.id='cameraHold';camera.setAttribute('aria-label','Tekan dan tahan untuk merekam video');$('rec').before(camera);
let cameraRecorder=null,cameraStream=null,cameraChunks=[],cameraTimer;
async function startShortVideo(){
 if(cameraRecorder)return;
 try{
  cameraStream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'},audio:true});
  const mime=['video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm'].find(x=>MediaRecorder.isTypeSupported(x));
  cameraRecorder=new MediaRecorder(cameraStream,mime?{mimeType:mime}:{});cameraChunks=[];
  cameraRecorder.ondataavailable=e=>{if(e.data.size)cameraChunks.push(e.data)};
  cameraRecorder.onstop=()=>{const blob=new Blob(cameraChunks,{type:cameraRecorder.mimeType||'video/webm'});cameraStream?.getTracks().forEach(t=>t.stop());cameraStream=null;cameraRecorder=null;camera.classList.remove('recording');if(blob.size)upload(blob);};
  cameraRecorder.start();camera.classList.add('recording');cameraTimer=setTimeout(stopShortVideo,15000);
 }catch{toast('Izinkan akses kamera dan mikrofon.');}
}
function stopShortVideo(){clearTimeout(cameraTimer);if(cameraRecorder&&cameraRecorder.state!=='inactive')cameraRecorder.stop();}
camera.addEventListener('pointerdown',e=>{e.preventDefault();camera.setPointerCapture?.(e.pointerId);startShortVideo();});
camera.addEventListener('pointerup',stopShortVideo);camera.addEventListener('pointercancel',stopShortVideo);camera.addEventListener('contextmenu',e=>e.preventDefault());
// Viewport mengecil mengikuti area terlihat saat keyboard terbuka.
function fitViewport(){const h=window.visualViewport?.height||window.innerHeight;document.documentElement.style.setProperty('--app-height',h+'px');if(!$('room').hidden)$('room').style.height=h+'px';}
window.visualViewport?.addEventListener('resize',fitViewport);window.visualViewport?.addEventListener('scroll',fitViewport);window.addEventListener('resize',fitViewport);fitViewport();
$('text').addEventListener('focus',()=>setTimeout(()=>{fitViewport();$('bar').scrollIntoView({block:'end'});},80));
// Stiker tambahan (vektor, lihat stiker-vektor.js). Nama yang sudah ada di STICKERS tidak ditambah dua kali.
for(const [name,svg] of Object.entries(STIKER_VEKTOR)){if(Object.hasOwn(STICKERS,name))continue;STICKERS[name]=svg;const b=btn('',()=>{send('sticker',name);$('stickers').hidden=true;});b.innerHTML=svg;b.setAttribute('aria-label','Stiker '+name);$('stickers').append(b);}

// Render status teks/tautan sebagai teks, bukan thumbnail gambar.
const showOriginal=show;
show=(list,i)=>{
 const item=list[i];
 if(!item||!['text','link'].includes(item.type))return showOriginal(list,i);
 const v=$('view');v.hidden=false;
 const content=el('div');content.style.cssText='max-width:620px;width:100%;padding:22px;border-radius:20px;background:linear-gradient(145deg,#075e54,#128c7e);font-size:22px;overflow-wrap:anywhere;text-align:center';
 const raw=item.caption||'';
 if(item.type==='link'){
  const first=raw.split(/\s+/)[0];
  const a=el('a','',first);a.href=first;a.target='_blank';a.rel='noopener';a.style.color='white';content.append(a);
  if(raw.slice(first.length).trim())content.append(el('p','',raw.slice(first.length).trim()));
 }else content.textContent=raw;
 v.replaceChildren(el('b','',names[item.user_id]||'Status'),content,btn(i+1<list.length?'Berikutnya':'Tutup',()=>show(list,i+1),'go'));
 if(item.user_id===me)v.append(btn('Hapus status',async()=>{await db.from('stories').delete().eq('id',item.id);show([],0);loadStories();}));
};
// Indikator sedang mengetik dengan tiga titik bergelombang.
const typingObserver=new MutationObserver(()=>{
 const value=sub.textContent||'';
 if(!value.includes('sedang mengetik')||sub.querySelector('.typingwave'))return;
 const prefix=value.replace('sedang mengetik…','').replace('sedang mengetik','').trim();
 sub.replaceChildren(document.createTextNode(prefix+(prefix?' sedang mengetik ':'')));
 const wave=el('span','typingwave');wave.setAttribute('aria-label','sedang mengetik');
 wave.append(el('i'),el('i'),el('i'));sub.append(wave);
});
typingObserver.observe(sub,{childList:true,characterData:true,subtree:true});

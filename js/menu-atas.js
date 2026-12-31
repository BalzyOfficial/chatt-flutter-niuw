// Polesan interaksi ala WhatsApp: menu titik tiga, profil layar penuh, dan balas dengan geser.
document.head.insertAdjacentHTML('beforeend', `<style>
#more{width:42px;height:42px;min-width:42px;padding:0;border-radius:50%;font-size:24px;background:#ffffff18;color:#fff}
#moremenu{position:fixed;z-index:9;right:10px;top:calc(env(safe-area-inset-top) + 58px);width:min(240px,80vw);padding:6px;background:var(--card);color:var(--ink);border-radius:14px;box-shadow:0 8px 30px #0004;display:flex;flex-direction:column}
#moremenu button{width:100%;justify-content:flex-start;border-radius:10px;background:transparent;padding:12px 14px}
#moremenu button:active{background:var(--soft)}
#profilepage{position:fixed;inset:0;z-index:8;background:var(--bg);color:var(--ink);display:flex;flex-direction:column;overflow:auto}
#profilepage header{flex:none}#profilepage .profilehero{display:flex;flex-direction:column;align-items:center;gap:10px;padding:28px 18px;background:var(--soft)}
#profilepage .profilehero .ava{width:104px;height:104px;font-size:42px}#profilepage .profiledata{padding:18px;display:flex;flex-direction:column;gap:14px}
#profilepage .profiledata .info{padding:14px;background:var(--card);border-radius:14px;overflow-wrap:anywhere}
#profilepage .profiledata small{display:block;color:var(--muted);margin-bottom:5px}
#profilepage .member{padding:8px 0;border-bottom:1px solid var(--line)}
#stickers .maker{border:1px dashed var(--muted);background:var(--soft);border-radius:14px;min-width:58px;min-height:58px;font-size:12px;display:flex;flex-direction:column;gap:2px}
.msg.swipe-reply{transition:transform .12s ease;box-shadow:0 0 0 2px #00a88455}
@media(min-width:641px){#profilepage{max-width:640px;margin:auto;box-shadow:0 0 28px #0003}}
</style>`);
const more = isiIkon(btn('', () => toggleMore()), 'more'); more.id='more'; more.setAttribute('aria-label','Menu lainnya'); $('logout').before(more);
const roomMore=isiIkon(btn('',()=>toggleMore()),'more'); roomMore.id='roommore'; roomMore.setAttribute('aria-label','Menu chat'); $('room').querySelector('header').append(roomMore);
const moremenu = el('div'); moremenu.id='moremenu'; moremenu.hidden=true; document.body.append(moremenu);
function closeMore(){moremenu.hidden=true;}
function toggleMore(){} // isi: pengaturan.js
document.addEventListener('click',e=>{if(!moremenu.hidden&&!moremenu.contains(e.target)&&!more.contains(e.target)&&!roomMore.contains(e.target))closeMore();});
// Pindahkan aksi simpan/cari dari header agar tidak memenuhi bar atas.
['save','findchat','findall'].forEach(id=>{if($(id)) $(id).hidden=true;});
// Buat stiker dirapikan menjadi tombol kecil yang konsisten.
if (typeof maker!=='undefined') { maker.classList.add('maker'); maker.textContent=''; maker.append(isiIkon(el('span'),'plus'),el('small','','Buat stiker'),pick); }
// Profil detail ditampilkan sebagai halaman, bukan toast/dialog.
const profilePage=el('section'); profilePage.id='profilepage'; profilePage.hidden=true; document.body.append(profilePage);
function closeProfile(){profilePage.hidden=true;}
async function openProfile(id){
  await loadNames([id]);
  const group=groups.has(id), data=profs[id]||{}, top=el('header');
  const back=isiIkon(btn('',closeProfile),'back'); back.setAttribute('aria-label','Kembali'); back.style.cssText='background:none;color:white;padding:0 10px';
  top.append(back,el('b','',group?'Info grup':'Info kontak'));
  const hero=el('div','profilehero'); hero.append(ava(id),el('b','',names[id]||'Pengguna'),el('span','',group?'Grup Obrol':'@'+(data.username||names[id]||'')));
  const body=el('div','profiledata');
  const info=(heading,value)=>{const d=el('div','info');d.append(el('small','',heading),el('div','',value||'Belum ada info'));body.append(d);};
  if(group){const g=groups.get(id);info('Deskripsi','Grup '+g.name);info('Anggota',String(g.members.length)+' anggota');
    const members=el('div','info');members.append(el('small','','Anggota grup'));
    for(const m of g.members){await loadNames([m.user_id]);const line=el('div','member');line.append(ava(m.user_id),el('span','',names[m.user_id]||'Pengguna'));members.append(line);}body.append(members);
  } else {info('Info',data.bio);info('Username','@'+(data.username||names[id]||''));}
  profilePage.replaceChildren(top,hero,body);profilePage.hidden=false;
}
$('peername').onclick=()=>openProfile(other);
// Swipe dari kanan/kiri pada bubble untuk membalas; tekan lama tetap membuka menu pesan.
let swipe=null;
$('log').addEventListener('touchstart',e=>{const d=e.target.closest('.msg');if(!d)return;const t=e.touches[0];swipe={id:d.dataset.id,x:t.clientX,y:t.clientY,done:false};},{passive:true});
$('log').addEventListener('touchend',e=>{if(!swipe)return;const t=e.changedTouches[0],dx=t.clientX-swipe.x,dy=t.clientY-swipe.y;const m=msgs.find(x=>String(x.id)===swipe.id);if(m&&!swipe.done&&Math.abs(dx)>58&&Math.abs(dx)>Math.abs(dy)*1.35){setReply(m);const d=$('log').querySelector(`[data-id="${swipe.id}"]`);d?.classList.add('swipe-reply');setTimeout(()=>d?.classList.remove('swipe-reply'),350);}swipe=null;},{passive:true});
// Labelkan penutupan panggilan grup sebagai diakhiri, bukan ajakan bergabung.
const oldLeave=leave;
leave=function(){const r=room;if(r){send('system','mengakhiri panggilan grup',r.gid);}oldLeave();};

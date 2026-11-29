'use strict';
// Double Shuffle site v1 — public content only. No unpublished manuscript is bundled.
const config = { source: './data/chapters.json' };
const $ = selector => document.querySelector(selector);
const storyList = $('#storyList');
const readerDialog = $('#readerDialog');
const ageDialog = $('#ageDialog');
let chapters = [];
let query = '';
let rating = 'all';
let current = null;
let pending = null;
let ageVerifiedInPage = false;

function isPublic(x) {
  return x && x.published === true && ['已發布', '已發佈'].includes(x.status) &&
    typeof x.id === 'string' && x.id.trim() &&
    typeof x.title === 'string' && x.title.trim() &&
    typeof x.content === 'string' && x.content.trim();
}
function normalize(x) {
  return {id:x.id.trim(), title:x.title.trim(), content:x.content,
    order:Number.isFinite(Number(x.order)) ? Number(x.order):999,
    rating:x.rating === '18+'?'18+':'一般',
    cp:Array.isArray(x.cp)?x.cp.filter(s=>typeof s==='string'):[],
    subtitle:typeof x.subtitle==='string'?x.subtitle:'',
    soundtrack:Object.prototype.hasOwnProperty.call(x,'soundtrack') ? x.soundtrack : (x.title.trim()==='最後一名病人'?{title:'癒合',artist:'告五人',videoId:'3O6LTk8Kct0',loop:true}:null), published:true, status:'已發布'};
}
function node(tag, className, text) {
  const n=document.createElement(tag);
  if(className)n.className=className;
  if(text!==undefined)n.textContent=text;
  return n;
}
function emptyState(filtered=false){
  const box=node('div','empty-collection');
  box.append(node('div','empty-ornament','✧'));
  box.append(node('h3','',filtered?'沒有符合的故事':'故事，即將開始。'));
  box.append(node('p','',filtered?'試著調整搜尋或分級條件。':'每一篇故事，都會在準備好時，從這裡慢慢展開。'));
  return box;
}
function visible(){
  const key=query.trim().toLocaleLowerCase();
  return chapters.filter(ch =>
    (rating === 'all'||ch.rating===rating) &&
    (!key||[ch.title,ch.subtitle,...ch.cp].join(' ').toLocaleLowerCase().includes(key))
  );
}
function render() {
  storyList.replaceChildren();
  const filtered=visible();
  $('#storyTools').hidden=chapters.length===0;
  $('#storyCount').textContent=chapters.length ? `${chapters.length} STORIES` : '';
  if(!filtered.length){storyList.append(emptyState(chapters.length>0));return;}
  filtered.forEach((ch,index)=>{
    const row=node('button','story-row');row.type='button';
    const number=node('span','story-number',String(ch.order || (index+1)).padStart(2,'0'));
    const inner=node('span','story-name',ch.title);
    if(ch.subtitle)inner.append(node('span','story-sub',ch.subtitle));
    row.append(number,inner,node('span',ch.rating==='18+'?'story-rating adult':'story-rating',ch.rating),node('span','story-arrow','↗'));
    row.addEventListener('click',()=>openChapter(ch));
    storyList.append(row);
  });
}
function currentRequest(){
  const match=/^#\/?read\/(.+)$/i.exec(location.hash);
  if(!match)return null;
  try{return decodeURIComponent(match[1])}catch(_){return null}
}
function route(){
  const slug=currentRequest();
  if(!slug){stopSoundtrack();current=null;pending=null;if(readerDialog.open)readerDialog.close();if(ageDialog.open)ageDialog.close();return}
  const ch=chapters.find(x=>x.id===slug);
  if(!ch){goToList();return}
  if(ch.rating==='18+'&&!ageConfirmed()){
    pending=ch;stopSoundtrack();current=null;
    if(readerDialog.open)readerDialog.close();
    if(!ageDialog.open)ageDialog.showModal();
    return;
  }
  pending=null;if(ageDialog.open)ageDialog.close();
  if(readerDialog.open && current===ch)return;
  displayReader(ch);
}
function openChapter(ch){
  const hash='#/read/'+encodeURIComponent(ch.id);
  if(location.hash===hash)route();else location.hash=hash;
}
function goToList(){
  stopSoundtrack();
  if(location.hash==='#stories')route();
  else location.hash='#stories';
}
function ageConfirmed(){
  if(ageVerifiedInPage)return true;
  try {return sessionStorage.getItem('doubleShuffleAgeConfirmed')==='yes'}catch(_){return false}
}
function markAgeConfirmed(){
  ageVerifiedInPage=true;
  try{sessionStorage.setItem('doubleShuffleAgeConfirmed','yes')}catch(_){}
}
// The embedded YouTube player remains visible and provides pause/resume.
// Removing its iframe stops playback, including when leaving a chapter.
function stopSoundtrack(message='音樂已停止，可以再次播放。'){
  const player=$('#readerSoundtrack .soundtrack-video');
  if(player)player.replaceChildren();
  const play=$('#soundtrackPlay');
  const stop=$('#soundtrackStop');
  const status=$('#soundtrackStatus');
  if(play){play.disabled=false;play.textContent='▶ 播放音樂';}
  if(stop)stop.disabled=true;
  if(status)status.textContent=message;
}
function renderSoundtrack(ch){
  stopSoundtrack();
  const area=$('#readerSoundtrack');area.replaceChildren();area.hidden=true;
  const finish=$('#readerFinish');finish.hidden=true;
  $('#readerFinishStatus').textContent='';
  const track=ch.soundtrack;
  if(!track || typeof track.videoId!=='string' || !/^[A-Za-z0-9_-]{11}$/.test(track.videoId))return;
  area.hidden=false;finish.hidden=false;
  area.append(node('p','soundtrack-label','READING SOUNDTRACK · 隨文配樂'));
  area.append(node('p','soundtrack-name',[track.title||'本篇閱讀配樂',track.artist].filter(Boolean).join(' — ')));
  const link=node('a','soundtrack-link','在 YouTube 開啟');link.href='https://www.youtube.com/watch?v='+track.videoId;link.target='_blank';link.rel='noopener noreferrer';
  const play=node('button','soundtrack-button','▶ 播放音樂');play.type='button';play.id='soundtrackPlay';
  const stop=node('button','soundtrack-button','■ 停止音樂');stop.type='button';stop.id='soundtrackStop';stop.disabled=true;
  const player=node('div','soundtrack-video');
  const status=node('p','soundtrack-status',track.loop===false?'尚未播放・預設單次播放。':'尚未播放・預設單曲循環。');status.id='soundtrackStatus';status.setAttribute('role','status');
  const loopLabel=node('label','soundtrack-loop');
  const loop=document.createElement('input');loop.type='checkbox';loop.checked=track.loop!==false;
  loopLabel.append(loop,document.createTextNode(' 單曲循環'));
  const hint=node('p','soundtrack-hint','可使用影片內的播放／暫停控制。變更循環設定後，請停止再重新播放。離開文章會停止站內音樂。');
  play.addEventListener('click',()=>{
    if(!readerDialog.open || current!==ch || player.childElementCount)return;
    const params=new URLSearchParams({playsinline:'1',autoplay:'1',controls:'1'});
    if(loop.checked){params.set('loop','1');params.set('playlist',track.videoId);}
    const frame=document.createElement('iframe');frame.src='https://www.youtube-nocookie.com/embed/'+track.videoId+'?'+params.toString();frame.title='YouTube 隨文配樂';frame.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';frame.allowFullscreen=true;frame.referrerPolicy='strict-origin-when-cross-origin';
    player.append(frame);play.disabled=true;stop.disabled=false;
    status.textContent=loop.checked?'已載入播放器・單曲循環。若未自動播放，請點影片播放。':'已載入播放器・單次播放。若未自動播放，請點影片播放。';
    $('#readerFinishStatus').textContent='';
  });
  stop.addEventListener('click',()=>stopSoundtrack());
  area.append(play,stop,link,loopLabel,status,hint,player);
}
function displayReader(ch){
  renderSoundtrack(ch);
  current=ch;
  $('#readerIndex').textContent=`STORY ${String(ch.order).padStart(2,'0')} / DOUBLE SHUFFLE`;
  $('#readerTitle').textContent=ch.title;
  const tags=$('#readerTags');tags.replaceChildren();
  [...ch.cp,ch.rating].forEach(text=>tags.append(node('span','',text)));
  const body=$('#readerBody');body.replaceChildren();
  ch.content.split(/\n\s*\n/).filter(x=>x.trim()).forEach(p=>body.append(node('p','',p.trim())));
  const i=chapters.indexOf(ch);
  $('#readerPrev').disabled=i<=0;
  $('#readerNext').disabled=i>=chapters.length-1;
  if(!readerDialog.open)readerDialog.showModal();
  $('.reader-scroll').scrollTop=0;
}
function relative(offset){
  const ch=chapters[chapters.indexOf(current)+offset];if(ch)openChapter(ch);
}
$('#storySearch').addEventListener('input',e=>{query=e.target.value;render()});
document.querySelectorAll('.filter').forEach(btn=>btn.addEventListener('click',()=>{
  rating=btn.dataset.rating;
  document.querySelectorAll('.filter').forEach(x=>{
    const active=x===btn;x.classList.toggle('active',active);x.setAttribute('aria-pressed',String(active));
  });
  render();
}));
$('#readerFinishStop').addEventListener('click',()=>{
  stopSoundtrack();
  $('#readerFinishStatus').textContent='閱讀完畢・音樂已停止。';
});
$('#readerClose').addEventListener('click',goToList);
$('#readerBack').addEventListener('click',goToList);
$('#readerPrev').addEventListener('click',()=>relative(-1));
$('#readerNext').addEventListener('click',()=>relative(1));
$('#ageCancel').addEventListener('click',goToList);
$('#ageConfirm').addEventListener('click',()=>{markAgeConfirmed();route()});
readerDialog.addEventListener('close',()=>{if(!readerDialog.open){stopSoundtrack();current=null;$('#readerSoundtrack').replaceChildren();}});
window.addEventListener('pagehide',()=>stopSoundtrack());
readerDialog.addEventListener('cancel',e=>{e.preventDefault();goToList()});
ageDialog.addEventListener('cancel',e=>{e.preventDefault();goToList()});
window.addEventListener('hashchange',route);
window.addEventListener('popstate',route);
fetch(config.source,{cache:'no-store'})
  .then(r=>{if(!r.ok)throw Error(`HTTP ${r.status}`);return r.json()})
  .then(data=>{
    const items=Array.isArray(data)?data:(Array.isArray(data.chapters)?data.chapters:[]);
    chapters=items.filter(isPublic).map(normalize).sort((a,b)=>a.order-b.order);
    render();route();
  })
  .catch(error=>{
    console.error('Failed to load public chapters',error);
    storyList.replaceChildren(node('div','empty-collection','篇章載入暫時中斷，請稍後再試。'));
  });

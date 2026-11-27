/* Double Shuffle — 苦盡甘來未必來 — article-only music enhancement.
   Install after app.js. Existing readerMusicFrame must be a container or iframe. */
(() => {
  'use strict';
  const frameId = 'readerMusicFrame';
  const dockId = 'readerMusicDock';
  let current = null, stopped = null, loop = true;
  const frame = () => document.getElementById(frameId);
  const iframe = () => { const f = frame(); return f?.tagName === 'IFRAME' ? f : f?.querySelector('iframe'); };
  function visible(el) {
    return !!el && el.isConnected && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden' && !el.closest('[hidden], [aria-hidden="true"]');
  }
  function command(func) {
    const f = iframe();
    if (!f) return;
    try { f.contentWindow.postMessage(JSON.stringify({event:'command',func,args:[]}), new URL(f.src).origin); } catch (_) {}
  }
  function stop() {
    const f = iframe();
    if (f && /youtube(?:-nocookie)?\.com\/embed\//.test(f.src)) {
      stopped = {element:f, src:f.src};
      command('stopVideo');
      f.src = 'about:blank';
    }
    current = null;
    status('音樂已停止');
  }
  function status(s) { const e = document.getElementById('bittersweetMusicStatus'); if(e) e.textContent=s; }
  function enhance(f) {
    if (!f || !visible(document.getElementById(dockId) || f)) return;
    let u; try { u = new URL(f.src); } catch (_) { return; }
    if (!['www.youtube.com','www.youtube-nocookie.com','youtube.com'].includes(u.hostname)) return;
    const id = u.pathname.match(/^\/embed\/([\w-]{11})$/)?.[1]; if (!id) return;
    u.searchParams.set('enablejsapi','1'); u.searchParams.set('playsinline','1');
    if (location.protocol.startsWith('http')) u.searchParams.set('origin',location.origin);
    u.searchParams.set('loop',loop?'1':'0');
    if(loop) u.searchParams.set('playlist',id); else u.searchParams.delete('playlist');
    if (u.href !== f.src) f.src=u.href;
    if(current !== f) {current=f; stopped=null; status('已選擇音樂，請按播放');}
  }
  function button(label, fn) {const b=document.createElement('button');b.type='button';b.textContent=label;b.addEventListener('click',fn);return b;}
  function setup() {
    const dock=document.getElementById(dockId);
    if(!dock) return;
    if(!document.getElementById('bittersweetMusicControls')) {
    const controls=document.createElement('div');controls.id='bittersweetMusicControls';
    const s=document.createElement('span');s.id='bittersweetMusicStatus';s.setAttribute('role','status');s.textContent='等待播放';controls.append(s);
    controls.append(button('▶ 播放／繼續',()=>{
      if(stopped && iframe()===stopped.element && visible(dock)){const u=new URL(stopped.src);u.searchParams.set('autoplay','1');stopped.element.src=u.href;stopped=null;status('請按影片播放鍵（如需要）');}
      else {command('playVideo');status('已送出播放指令');}
    }),button('Ⅱ 暫停',()=>{command('pauseVideo');status('已送出暫停指令');}),button('■ 停止',stop));
    const b=button('↻ 循環：開',()=>{loop=!loop;b.textContent=loop?'↻ 循環：開':'↻ 循環：關';b.setAttribute('aria-pressed',String(loop));enhance(iframe());});b.setAttribute('aria-pressed','true');controls.append(b);dock.append(controls);
    }
    // Place the completion control after the article content when a matching container exists.
    const body=document.querySelector('#readerBody, #readerContent, #articleContent, .reader-body, .reader-content');
    if(body && !document.getElementById('bittersweetFinishReading')) {const end=button('閱讀完畢・停止音樂',stop);end.id='bittersweetFinishReading';body.after(end);}
  }
  function refresh(){setup(); const f=iframe();const dock=document.getElementById(dockId);if(f && !visible(dock||f)){if(current===f)stop();stopped=null;return;}if(f)enhance(f);else {current=null;stopped=null;}}
  function start(){refresh();let scheduled=false;new MutationObserver(()=>{if(!scheduled){scheduled=true;requestAnimationFrame(()=>{scheduled=false;refresh();});}}).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['src','class','style','hidden','aria-hidden']});}
  window.addEventListener('pagehide',stop);window.addEventListener('popstate',stop);window.addEventListener('hashchange',stop);
  window.BittersweetMusic={stop,leaveArticle:stop,enterArticle:stop};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();

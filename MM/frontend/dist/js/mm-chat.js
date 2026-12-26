/* Machine Monitor floating assistant. Loaded on every page. Talks to the dashboard server at ENDPOINT.
 * AR/EN interface, formatted answers, and a Start button when the local server is not running. */
(()=>{
  'use strict';
  if(document.getElementById('mmChatRoot'))return;
  const config=window.MM_CHAT_CONFIG||{};
  const ENDPOINT=typeof config.endpoint==='string'?config.endpoint.trim():'';
  const STORAGE_KEY='mm:chat:session-v1',LANG_KEY='mm:chat:lang';
  const MAX_HISTORY=24,MAX_MESSAGE=2000,MAX_REPLY=6000;
  const SERVER='http://127.0.0.1:8000';
  const T={
    en:{dir:'ltr',lang:'ع',title:'Machine Monitor Assistant',sub:'Machine safety assistant',launch:'Ask Machine Monitor',status:'Connecting when you send',ok:'Connected',fail:'Connection unavailable',
      wH:'Watch your machine.',wP:'Ask about the sensors, limits, alerts and machine safety.',ph:'Ask about your machine...',
      foot:'Prototype only · Not a certified safety device',you:'YOU',sys:'SYSTEM',typing:'Thinking…',slow:'The request took too long. Please try again.',
      down:'The Machine Monitor server is not running.',start:'Start Machine Monitor',hint:'If nothing happens, double-click START-WINDOWS.bat in the project folder.',
      waiting:'Starting the server… the first start can take up to a minute.',up:'The server is running. Ask your question again.',live:'Open the live dashboard',
      nokey:'The AI key is missing. Add GEMINI_API_KEY to the .env file, then restart the server.',busy:'Too many requests. Wait a minute and try again.',err:'Could not get a reply. Please try again.',
      chips:[['Temperature limit','What are the GA 37 temperature limits?'],['Vibration sensor','What does the MPU6050 measure?'],['Current status','Is there a live reading from the machine now?'],['Sensor details','Give me details about the sensor: ',1]]},
    ar:{dir:'rtl',lang:'EN',title:'مساعد Machine Monitor',sub:'مساعد أمان الماكينات',launch:'اسأل Machine Monitor',status:'يتصل عند الإرسال',ok:'متصل',fail:'الاتصال غير متاح',
      wH:'راقب بوضوح.',wP:'اسأل عن الحساسات والحدود والتنبيهات وأمان الماكينات.',ph:'اسأل عن الماكينة...',
      foot:'دعم بحثي · راجع مهندس السلامة',you:'أنت',sys:'النظام',typing:'جاري التفكير…',slow:'استغرق الطلب وقتًا طويلًا. حاول مرة أخرى.',
      down:'سيرفر Machine Monitor غير شغال.',start:'تشغيل Machine Monitor',hint:'لو لم يحدث شيء، اضغط مرتين على START-WINDOWS.bat في مجلد المشروع.',
      waiting:'جاري تشغيل السيرفر… أول تشغيل قد يستغرق دقيقة.',up:'السيرفر شغال. اسأل سؤالك مرة أخرى.',live:'افتح الداشبورد الحي',
      nokey:'مفتاح الذكاء الاصطناعي غير موجود. أضف GEMINI_API_KEY في ملف .env ثم أعد تشغيل السيرفر.',busy:'طلبات كثيرة. انتظر دقيقة وحاول مرة أخرى.',err:'تعذّر الحصول على رد. حاول مرة أخرى.',
      chips:[['حد الحرارة','إيه حدود الحرارة لماكينة GA 37؟'],['حساس الاهتزاز','الـ MPU6050 بيقيس إيه؟'],['الحالة دلوقتي','فيه قراءة حية من الماكينة دلوقتي؟'],['تفاصيل حساس','قدّم تفاصيل شاملة عن حساس: ',1]]}
  };
  let lang='en';
  try{lang=localStorage.getItem(LANG_KEY)||((navigator.language||'').toLowerCase().startsWith('ar')?'ar':'en')}catch{}
  if(!T[lang])lang='en';
  const tr=()=>T[lang];
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const md=t=>esc(t).replace(/^#{1,4}[ \t]*(.+)$\n?/gm,'<h4>$1</h4>').replace(/\*\*(.+?)\*\*/g,'<b>$1</b>').replace(/^[ \t]*[-*][ \t]+/gm,'• ')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g,'<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
  const body=document.body;
  const root=document.createElement('aside');
  root.className='mm-chat-root';root.id='mmChatRoot';root.dataset.connected=ENDPOINT?'pending':'no';
  root.setAttribute('aria-label','Machine Monitor assistant');
  root.innerHTML=`
    <section class="mm-chat-panel" id="mmChatPanel" role="dialog" aria-label="Machine Monitor assistant" aria-hidden="true" hidden>
      <header class="mm-chat-header">
        <span class="mm-chat-avatar"><img src="dist/img/mm-mark.png" alt="" /></span>
        <span class="mm-chat-heading"><strong id="mmChatTitle"></strong><span class="mm-chat-status"><span class="mm-chat-dot" aria-hidden="true"></span><span id="mmChatStatus"></span></span></span>
        <span class="mm-chat-head-actions"><button class="mm-chat-action mm-chat-lang" id="mmChatLang" type="button" title="English / العربية" aria-label="Switch language"></button><button class="mm-chat-action" id="mmChatClear" type="button" title="Clear conversation" aria-label="Clear conversation"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 10v7M14 10v7"/></svg></button><button class="mm-chat-action" id="mmChatClose" type="button" title="Close" aria-label="Close assistant"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg></button></span>
      </header>
      <div class="mm-chat-messages" id="mmChatMessages" role="log" aria-live="polite" aria-relevant="additions text">
        <div class="mm-chat-welcome" id="mmChatWelcome"><div class="mm-chat-welcome-icon" aria-hidden="true">✳</div><strong id="mmChatWH"></strong><p id="mmChatWP"></p></div>
      </div>
      <div class="mm-chat-suggestions" id="mmChatChips" aria-label="Suggested questions"></div>
      <form class="mm-chat-form" id="mmChatForm"><label class="mm-chat-input-wrap" for="mmChatInput"><textarea class="mm-chat-input" id="mmChatInput" rows="1" maxlength="${MAX_MESSAGE}" aria-label="Message the assistant"></textarea></label><button class="mm-chat-send" type="submit" id="mmChatSend" aria-label="Send message"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 14-7-4 14-3-7-7 0Z"/><path d="m12 12 7-7"/></svg></button></form>
      <div class="mm-chat-footnote" id="mmChatFoot"></div>
    </section>
    <button class="mm-chat-launch" id="mmChatLaunch" type="button" aria-expanded="false" aria-controls="mmChatPanel" aria-label="Open Machine Monitor assistant"><span class="mm-chat-launch-text"><strong id="mmChatLT"></strong><small id="mmChatLS"></small></span><span class="mm-chat-launch-disc"><img src="dist/img/mm-mark.png" alt="" /></span></button>`;
  body.append(root);
  const $=sel=>root.querySelector(sel);
  const panel=$('#mmChatPanel'),launch=$('#mmChatLaunch'),input=$('#mmChatInput');
  const form=$('#mmChatForm'),send=$('#mmChatSend'),messages=$('#mmChatMessages'),status=$('#mmChatStatus'),chips=$('#mmChatChips');
  let history=[],pending=false,open=false,lastFocus=null,activeController=null,pollTimer=null;
  const safeGet=()=>{try{return sessionStorage.getItem(STORAGE_KEY)}catch{return null}};
  const safeSet=()=>{try{sessionStorage.setItem(STORAGE_KEY,JSON.stringify(history.slice(-MAX_HISTORY)))}catch{}};
  const safeRemove=()=>{try{sessionStorage.removeItem(STORAGE_KEY)}catch{}};
  function updateStatus(text,connected){status.textContent=text;root.dataset.connected=connected}
  function applyLang(){
    const t=tr();panel.dir=t.dir;
    $('#mmChatTitle').textContent=t.title;$('#mmChatLT').textContent=t.launch;$('#mmChatLS').textContent=t.sub;
    $('#mmChatWH').textContent=t.wH;$('#mmChatWP').textContent=t.wP;$('#mmChatFoot').textContent=t.foot;
    $('#mmChatLang').textContent=t.lang;input.placeholder=t.ph;
    if(root.dataset.connected==='pending'||root.dataset.connected==='no')status.textContent=t.status;
    chips.innerHTML='';
    t.chips.forEach(([label,prompt,fill])=>{const b=document.createElement('button');b.className='mm-chat-suggest';b.type='button';b.textContent=label;b.dataset.chatPrompt=prompt;if(fill)b.dataset.fill='1';chips.append(b)});
  }
  function addMessage(role,content,record=true){
    const t=tr(),div=document.createElement('div');div.className='mm-chat-message';div.dataset.role=role;
    const title=document.createElement('span');title.className='mm-chat-message-label';title.textContent=role==='user'?t.you:role==='assistant'?'Machine Monitor':t.sys;
    const bubble=document.createElement('div');bubble.className='mm-chat-bubble';
    if(role==='assistant')bubble.innerHTML=md(content);else bubble.textContent=String(content??'');
    div.append(title,bubble);messages.append(div);
    if(record&&(role==='user'||role==='assistant')){
      history.push({role,content:String(content??'').slice(0,role==='assistant'?MAX_REPLY:MAX_MESSAGE)});
      history=history.slice(-MAX_HISTORY);safeSet();
    }
    messages.scrollTop=messages.scrollHeight;
    return div;
  }
  function renderHistory(){
    const raw=safeGet();if(!raw)return;
    try{const parsed=JSON.parse(raw);if(!Array.isArray(parsed))return;
      parsed.slice(-MAX_HISTORY).forEach(m=>{if((m?.role==='user'||m?.role==='assistant')&&typeof m.content==='string'&&m.content.length<=MAX_REPLY)addMessage(m.role,m.content,false)});
      history=parsed.filter(m=>(m?.role==='user'||m?.role==='assistant')&&typeof m.content==='string').slice(-MAX_HISTORY);
      if(history.length)$('#mmChatWelcome').style.display='none';
    }catch{safeRemove()}
  }
  function setOpen(value){
    if(open===value)return;
    open=value;
    if(open){
      lastFocus=document.activeElement;
      panel.hidden=false;panel.setAttribute('aria-hidden','false');
      root.classList.add('is-open');launch.setAttribute('aria-expanded','true');launch.setAttribute('aria-label','Close Machine Monitor assistant');
      setTimeout(()=>{if(open)input.focus({preventScroll:true})},60);
      messages.scrollTop=messages.scrollHeight;
    }else{
      root.classList.remove('is-open');launch.setAttribute('aria-expanded','false');launch.setAttribute('aria-label','Open Machine Monitor assistant');
      panel.setAttribute('aria-hidden','true');panel.hidden=true;
      if(lastFocus?.isConnected&&lastFocus!==document.body){lastFocus.focus({preventScroll:true})}else launch.focus({preventScroll:true});
    }
  }
  function setBusy(value){pending=value;send.disabled=value;input.disabled=value;root.querySelectorAll('[data-chat-prompt]').forEach(el=>el.disabled=value)}
  function typing(){
    const el=document.createElement('div');el.className='mm-chat-typing';el.setAttribute('aria-label',tr().typing);
    for(let i=0;i<3;i++)el.append(document.createElement('span'));
    const label=document.createElement('small');label.className='mm-chat-typing-label';label.textContent=tr().typing;el.append(label);
    messages.append(el);messages.scrollTop=messages.scrollHeight;return el;
  }
  // Server not running: show a Start button and wait until the server answers.
  function startHelp(){
    const t=tr();
    const div=addMessage('notice',t.down,false);
    const bubble=div.querySelector('.mm-chat-bubble');
    const a=document.createElement('a');a.className='mm-chat-start';a.href='mm://start';a.textContent=t.start;
    const hint=document.createElement('div');hint.className='mm-chat-start-hint';hint.textContent=t.hint;
    bubble.append(document.createElement('br'),a,hint);
    a.addEventListener('click',()=>{
      hint.textContent=t.waiting;clearInterval(pollTimer);let n=0;
      pollTimer=setInterval(async()=>{
        n++;
        try{await fetch(SERVER+'/assistant/api/health',{mode:'no-cors',cache:'no-store'});clearInterval(pollTimer);
          if(location.protocol==='file:'){const l=document.createElement('a');l.className='mm-chat-start';l.href=SERVER+'/dashboard.html';l.textContent=t.live;hint.replaceChildren(l)}
          else{hint.textContent=t.up;updateStatus(t.ok,'yes')}
        }catch{if(n>45){clearInterval(pollTimer);hint.textContent=t.hint}}
      },2000);
    });
  }
  function friendly(message){
    const t=tr();
    if(/not configured/i.test(message))return t.nokey;
    if(/too many requests/i.test(message)||/^429/.test(message))return t.busy;
    return message&&!/^HTTP \d+$/.test(message)&&!/^Unexpected/.test(message)?message:t.err;
  }
  async function ask(text){
    const query=text.trim();if(!query||pending)return;
    $('#mmChatWelcome').style.display='none';
    addMessage('user',query);input.value='';input.style.height='auto';
    setBusy(true);const indicator=typing();
    const controller=new AbortController();activeController=controller;
    const timeout=setTimeout(()=>controller.abort(),Math.max(3000,Number(config.timeoutMs)||25000));
    try{
      const createPayload=typeof config.createPayload==='function'?config.createPayload:(({message,history,page})=>({message,history,page}));
      const payload=createPayload({message:query,history:history.slice(0,-1),page:location.pathname+location.hash});
      const response=await fetch(ENDPOINT,{method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json, text/plain'},body:JSON.stringify(payload),credentials:'same-origin',signal:controller.signal});
      const type=response.headers.get('content-type')||'';
      const data=type.includes('json')?await response.json().catch(()=>null):await response.text();
      if(!response.ok)throw new Error((data&&(data.detail||data.error))||`HTTP ${response.status}`);
      const getReply=typeof config.getReply==='function'?config.getReply:(d=>d?.reply??d?.answer??d?.message??d?.response);
      const answer=getReply(data);
      if(typeof answer!=='string'||!answer.trim())throw new Error('Unexpected reply format');
      indicator.remove();addMessage('assistant',answer);updateStatus(tr().ok,'yes');
    }catch(error){
      indicator.remove();
      if(error?.name==='AbortError'){addMessage('notice',tr().slow,false);updateStatus(tr().fail,'fail')}
      else if(error instanceof TypeError){startHelp();updateStatus(tr().fail,'fail')}
      else{addMessage('notice',friendly(String(error?.message||'')),false);updateStatus(tr().fail,'fail')}
    }finally{clearTimeout(timeout);activeController=null;setBusy(false);input.focus({preventScroll:true})}
  }
  applyLang();renderHistory();
  launch.addEventListener('click',()=>setOpen(!open));
  $('#mmChatClose').addEventListener('click',()=>setOpen(false));
  $('#mmChatLang').addEventListener('click',()=>{lang=lang==='en'?'ar':'en';try{localStorage.setItem(LANG_KEY,lang)}catch{}applyLang();input.focus({preventScroll:true})});
  $('#mmChatClear').addEventListener('click',()=>{
    if(activeController)activeController.abort();clearInterval(pollTimer);
    history=[];safeRemove();messages.querySelectorAll('.mm-chat-message,.mm-chat-typing').forEach(el=>el.remove());
    $('#mmChatWelcome').style.display='';input.value='';input.focus({preventScroll:true});
  });
  chips.addEventListener('click',e=>{const b=e.target.closest('[data-chat-prompt]');if(!b||b.disabled)return;
    if(b.dataset.fill){input.value=b.dataset.chatPrompt;input.focus();return}
    ask(b.dataset.chatPrompt||'')});
  form.addEventListener('submit',event=>{event.preventDefault();ask(input.value)});
  input.addEventListener('keydown',event=>{if(event.key==='Enter'&&!event.shiftKey&&!event.isComposing){event.preventDefault();ask(input.value)}});
  input.addEventListener('input',()=>{input.style.height='auto';input.style.height=Math.min(input.scrollHeight,108)+'px'});
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&open){event.preventDefault();setOpen(false)}});
  document.addEventListener('pointerdown',event=>{if(open&&!root.contains(event.target)){setOpen(false)}});
  document.querySelectorAll('[data-menu-open]').forEach(button=>button.addEventListener('click',()=>{if(open)setOpen(false)}));
})();

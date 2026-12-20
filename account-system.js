(()=>{
  'use strict';
  const SUPABASE_URL='https://djumpimcwzhjujysznox.supabase.co';
  const SUPABASE_KEY='sb_publishable_c34TkPz6oG437WYMSPAKww_T5mFZPy7';
  const CHAT_KEY='acerola-ai-chats-v6';
  const CLOUD_VOICES=['marin','cedar','alloy','ash','ballad','coral','echo','fable','onyx','nova','sage','shimmer','verse'];
  const ACTIVE_KEY='acerola-ai-active-v6';
  const db=window.supabase?.createClient?.(SUPABASE_URL,SUPABASE_KEY);
  if(!db){
    const retry=()=>{
      if(window.__acerolaAccountSystemRetry)return;
      window.__acerolaAccountSystemRetry=true;
      const s=document.createElement('script');
      s.src='account-system.js?v=2.2.1-20261001-retry&retry='+Date.now();
      s.async=false;
      (document.body||document.head).appendChild(s);
    };
    window.addEventListener('acerola:supabase-ready',retry,{once:true});
    setTimeout(()=>{if(window.supabase?.createClient)retry()},12000);
    return;
  }
  // Acerola can run in an anonymous session. Account handles optional sign-in/profile management.
  const $=s=>document.querySelector(s);
  const esc=s=>String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
  const style=document.createElement('style');style.textContent=`#accountBtn{font:inherit;cursor:pointer}.account-sheet{position:fixed;z-index:40;inset:0;background:#000b;display:none;align-items:center;justify-content:center;padding:16px}.account-sheet.open{display:flex}.account-card{width:min(430px,100%);max-height:90vh;overflow:auto;background:#080e1d;border:1px solid #1d2b49;border-radius:20px;padding:20px;box-shadow:0 20px 80px #000}.account-card h2{margin:0 0 4px}.account-muted{color:#8495b1;font-size:11px;margin-bottom:16px}.account-input{width:100%;padding:11px;border:1px solid #1d2b49;border-radius:10px;background:#0b1428;outline:0;margin:5px 0 8px}.account-btn{width:100%;padding:11px;border:1px solid #236078;border-radius:10px;background:#0b2030;color:#00eaff;margin:5px 0;font-weight:700}.account-btn.google{border-color:#603052;color:#ff69b8;background:#190e1b}.account-btn.secondary{background:#0b1428;color:#f3f8ff;border-color:#1d2b49}.account-msg{min-height:18px;color:#8495b1;font-size:10px;margin-top:8px}.account-section-title{color:#20f6ff;font-size:8px;letter-spacing:1.5px;margin:15px 0 5px}.account-label{display:block;color:#8495b1;font-size:10px;margin-top:8px}.account-two{display:grid;grid-template-columns:1fr 1fr;gap:8px}.account-textarea{min-height:90px;resize:vertical}.account-divider{display:flex;align-items:center;gap:8px;color:#607390;font-size:9px;margin:12px 0}.account-divider:before,.account-divider:after{content:'';height:1px;background:#1d2b49;flex:1}.voice-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}.voice-row{padding:10px;border:1px solid #1d2b49;border-radius:10px;background:#0b1428}.voice-row label{display:block;color:#8495b1;font-size:10px;margin-bottom:5px}.voice-row select{width:100%;background:#080e1d;color:#f3f8ff;border:1px solid #1d2b49;border-radius:8px;padding:8px}.profile{padding:12px;border:1px solid #1d2b49;border-radius:12px;background:#0b1428;margin-bottom:10px}.profile b{display:block}.profile span{color:#8495b1;font-size:10px}.account-close{float:right;width:34px;height:34px;border:1px solid #1d2b49;border-radius:9px;background:#0c162a;color:#fff}`;document.head.appendChild(style);const finalStyle=document.createElement('style');finalStyle.textContent='.acerola-account-open{overflow:hidden!important}.account-sheet{background:rgba(0,0,0,.72);backdrop-filter:blur(10px);align-items:flex-end;padding:0}.account-card{width:min(720px,100%);max-height:92dvh;border:1px solid rgba(255,255,255,.09);border-bottom:0;border-radius:24px 24px 0 0;background:#202020;padding:22px 18px calc(24px + env(safe-area-inset-bottom,0px));box-shadow:0 -20px 80px rgba(0,0,0,.5)}.account-card h2{font-size:27px;letter-spacing:-.7px}.account-muted{color:#999}.account-close{border:0;border-radius:50%;background:#2b2b2b}.account-input{background:#171717;border-color:rgba(255,255,255,.09);border-radius:12px}.account-btn{background:#f1f1f1;color:#111;border:0;border-radius:13px}.account-btn.google,.account-btn.secondary{background:#2a2a2a;color:#f5f5f5;border-color:rgba(255,255,255,.08)}.profile,.voice-row{background:#2a2a2a;border-color:rgba(255,255,255,.08)}.account-section-title{color:#20f6ff}@media(max-width:520px){.account-sheet{padding:0}.account-card{padding:20px 16px calc(20px + env(safe-area-inset-bottom,0px));border-radius:24px 24px 0 0}}';document.head.appendChild(finalStyle);
  const sheet=document.createElement('div');sheet.className='account-sheet';sheet.innerHTML=`<div class="account-card"><button class="account-close" id="accClose">×</button><h2 id="accTitle">Acerola Account</h2><div class="account-muted" id="accSub">Sign in to keep your chats and memories across devices.</div><div id="accBody"></div></div>`;document.body.appendChild(sheet);
  const body=$('#accBody'),title=$('#accTitle'),sub=$('#accSub');
  function open(){sheet.classList.add('open');sheet.style.display='flex';sheet.style.zIndex='9999';document.body.classList.add('acerola-account-open');render()}function close(){sheet.classList.remove('open');sheet.style.display='none';document.body.classList.remove('acerola-account-open')}$('#accClose').onclick=close;sheet.onclick=e=>{if(e.target===sheet)close()};
  function oauthRedirect(){return new URL('./',location.href).href}
  function form(){body.innerHTML=`<button class="account-btn google" id="google">Continue with Google</button><div class="account-divider">OR EMAIL</div><input class="account-input" id="email" type="email" placeholder="Email address" autocomplete="email"><input class="account-input" id="pass" type="password" placeholder="Password (8+ characters)" autocomplete="current-password"><button class="account-btn" id="login">Log in</button><button class="account-btn secondary" id="signup">Create account</button><div class="account-msg" id="accMsg"></div>`;
    $('#google').onclick=async()=>{const {data:{session}}=await db.auth.getSession();const method=session?.user?.is_anonymous?'linkIdentity':'signInWithOAuth';const r=method==='linkIdentity'?await db.auth.linkIdentity({provider:'google'}):await db.auth.signInWithOAuth({provider:'google',options:{redirectTo:new URL('./',location.href).href}});if(r?.error)$('#accMsg').textContent=r.error.message};
    $('#login').onclick=()=>emailAuth(false);$('#signup').onclick=()=>emailAuth(true)}
  async function emailAuth(signup){
    const email=$('#email').value.trim(),password=$('#pass').value;
    if(!email||password.length<8){$('#accMsg').textContent='Enter a valid email and an 8+ character password.';return}
    $('#accMsg').textContent='Connecting…';
    try{
      const {data:{session}}=await db.auth.getSession();
      let r;
      if(signup&&session?.user?.is_anonymous){
        const u=await db.auth.updateUser({email,data:{name:email.split('@')[0]}});
        r=u;
        if(!u.error)r=await db.auth.updateUser({password});
      }else{
        r=signup
          ?await db.auth.signUp({email,password,options:{data:{name:email.split('@')[0]}}})
          :await db.auth.signInWithPassword({email,password});
      }
      if(r.error){$('#accMsg').textContent=r.error.message||'Authentication failed. Please try again.';return}
      $('#accMsg').textContent=signup?'Check your email to verify your account, then sign in.':'Signed in. Syncing Acerola…';
      setTimeout(()=>location.reload(),500);
    }catch(error){
      console.warn('Acerola email authentication failed:',error);
      $('#accMsg').textContent=error?.message||'A temporary connection error interrupted authentication. Please retry.';
    }
  }
  function voices(){try{return globalThis.speechSynthesis?.getVoices?.()||[]}catch(_){return []}}
  function refreshVoiceOptions(selected=''){const v=$('#voice');if(!v)return;const apply=()=>{v.innerHTML=voiceOptions(selected||localStorage.getItem('acerola-voice-id')||'');};apply();[50,250,750,1500].forEach(ms=>setTimeout(apply,ms));}
  function voiceOptions(selected){
    const vs=voices();
    if(!vs.length)return CLOUD_VOICES.map(x=>`<option value="cloud:${x}" ${String(selected)==='cloud:'+x||(!selected&&x==='marin')?'selected':''}>Acerola ${esc(x)} — cloud voice</option>`).join('');
    const lang=p?.language||'en-NG';
    const matches=vs.filter(v=>lang==='en'?/^en[-_]/i.test(v.lang):v.lang.toLowerCase()===lang.toLowerCase()||v.lang.toLowerCase().startsWith(lang.toLowerCase()+'-')||((lang==='en-NG'||lang==='en-GB'||lang==='en-US')&&/^en[-_]/i.test(v.lang)));
    const list=matches.length?matches:vs;
    const cloud=CLOUD_VOICES.map(x=>`<option value="cloud:${x}" ${String(selected)==='cloud:'+x?'selected':''}>Acerola ${esc(x)} — cloud voice</option>`).join('');
    return cloud+list.map((v,i)=>{const real=vs.indexOf(v);return `<option value="${real}" ${real===Number(selected)||(!selected&&!i)?'selected':''}>${esc(v.name)} — ${esc(v.lang)}</option>`}).join('');
  }
  function calcAge(birthDate){if(!birthDate)return '';const d=new Date(birthDate+'T00:00:00');if(Number.isNaN(d.getTime()))return '';const now=new Date();let age=now.getFullYear()-d.getFullYear();const before=(now.getMonth()<d.getMonth())||(now.getMonth()===d.getMonth()&&now.getDate()<d.getDate());if(before)age--;return age>=0&&age<130?String(age):''}
  async function render(){
    const {data:{session}}=await db.auth.getSession();
    if(!session||session.user?.is_anonymous){title.textContent='Acerola Account';sub.textContent='Sign in to keep your chats and memories across devices.';form();return}
    let {data:p}=await db.from('profiles').select('*').eq('id',session.user.id).maybeSingle();
    if(!p){await db.from('profiles').upsert({id:session.user.id,display_name:session.user.user_metadata?.name||session.user.email?.split('@')[0]||'Acerola user',updated_at:new Date().toISOString()},{onConflict:'id'});const q=await db.from('profiles').select('*').eq('id',session.user.id).maybeSingle();p=q.data||{}}
    const age=calcAge(p?.birth_date);
    title.textContent=p?.display_name||p?.preferred_name||session.user.email?.split('@')[0]||'Acerola user';
    sub.textContent='Your Acerola profile and personalization';
    body.innerHTML=`<div class="profile"><b>${esc(p?.display_name||'Acerola user')}</b><span>${esc(session.user.email||'')}</span>${age?'<span>Age: '+esc(age)+'</span>':''}</div>
      <div class="account-section-title">PROFILE</div>
      <label class="account-label">Display name<input class="account-input" id="displayName" value="${esc(p?.display_name||'')}" maxlength="80" placeholder="Your name"></label>
      <label class="account-label">Username<input class="account-input" id="username" value="${esc(p?.username||'')}" maxlength="30" placeholder="e.g. acerolaorion"></label>
      <label class="account-label">What should Acerola call you?<input class="account-input" id="preferredName" value="${esc(p?.preferred_name||'')}" maxlength="50" placeholder="Preferred name"></label>
      <div class="account-two">
        <label class="account-label">Birthday<input class="account-input" id="birthDate" type="date" value="${esc(p?.birth_date||'')}" max="${new Date().toISOString().slice(0,10)}"></label>
        <label class="account-label">Country<input class="account-input" id="country" value="${esc(p?.country||'')}" maxlength="80" placeholder="Country"></label>
      </div>
      <label class="account-label">Language<select class="account-input" id="language">
<option value="en" ${p?.language==='en'?'selected':''}>English</option>
<option value="en-NG" ${p?.language==='en-NG'?'selected':''}>Nigerian English</option>
<option value="en-GB" ${p?.language==='en-GB'?'selected':''}>British English</option>
<option value="en-US" ${p?.language==='en-US'?'selected':''}>US English</option>
<option value="fr" ${p?.language==='fr'?'selected':''}>French</option>
<option value="es" ${p?.language==='es'?'selected':''}>Spanish</option>
<option value="de" ${p?.language==='de'?'selected':''}>German</option>
<option value="pt" ${p?.language==='pt'?'selected':''}>Portuguese</option>
<option value="yo" ${p?.language==='yo'?'selected':''}>Yorùbá</option>
</select></label>
      <label class="account-label">About me<textarea class="account-input account-textarea" id="aboutMe" maxlength="1000" placeholder="Tell Acerola about yourself, your interests, goals, or how you like to work.">${esc(p?.about_me||'')}</textarea></label>
      <div class="account-section-title">VOICE</div>
      <div class="voice-grid"><div class="voice-row"><label>Voice profile</label><select id="voice">${voiceOptions(p?.voice_id||'')}</select></div><div class="voice-row"><label>Speech</label><button class="account-btn secondary" id="testVoice">Test voice</button></div></div>
      <button class="account-btn" id="saveProfile">Save profile</button>
      <button class="account-btn secondary" id="sync">Sync chats & memories</button>
      <button class="account-btn secondary" id="logout">Log out</button>
      <div class="account-msg" id="accMsg">Your profile is private to your account. Acerola can use these details for personalization.</div>`;
    const save=async()=>{
      const payload={id:session.user.id,display_name:$('#displayName').value.trim(),username:$('#username').value.trim().toLowerCase().replace(/[^a-z0-9_]/g,''),preferred_name:$('#preferredName').value.trim(),birth_date:$('#birthDate').value||null,country:$('#country').value.trim(),language:$('#language').value,about_me:$('#aboutMe').value.trim(),voice_id:$('#voice').value||'',updated_at:new Date().toISOString()};
      const r=await db.from('profiles').upsert(payload,{onConflict:'id'});const x=$('#accMsg');if(r.error){x.textContent='Could not save profile: '+r.error.message;return}localStorage.setItem('acerola-voice-id',payload.voice_id);x.textContent='Profile saved. Acerola will use it for personalization.';setTimeout(render,450)
    };
    $('#saveProfile').onclick=save;
    speechSynthesis?.addEventListener?.('voiceschanged',()=>refreshVoiceOptions(p?.voice_id||''));refreshVoiceOptions(p?.voice_id||'');
    $('#voice').onchange=()=>localStorage.setItem('acerola-voice-id',$('#voice').value);
    $('#language').onchange=()=>{
      const sel=$('#voice');
      if(sel){refreshVoiceOptions('');}
    };
    $('#testVoice').onclick=async()=>{
      const selected=String($('#voice').value||'');
      if(selected.startsWith('cloud:')){
        const {data:{session}}=await db.auth.getSession();
        if(!session){$('#accMsg').textContent='Sign in to test the cloud voice.';return}
        $('#accMsg').textContent='Generating voice sample…';
        try{
          const r=await fetch(SUPABASE_URL+'/functions/v1/acerola-audio',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+session.access_token,'apikey':SUPABASE_KEY},body:JSON.stringify({input:'Hello. I am Acerola.',voice:selected.slice(6),response_format:'mp3'})});
          const d=await r.json();
          if(!r.ok||!d?.audio)throw new Error(d?.error||'Voice generation failed');
          const audio=new Audio(d.audio);audio.onended=()=>{const x=$('#accMsg');if(x)x.textContent='Voice sample finished.'};await audio.play();
          $('#accMsg').textContent='Playing Acerola cloud voice…';
        }catch(e){$('#accMsg').textContent='Cloud voice unavailable: '+String(e?.message||e)}
        return;
      }
      const vs=voices(),v=vs[Number(selected)];
      if(!globalThis.speechSynthesis||!globalThis.SpeechSynthesisUtterance){$('#accMsg').textContent='Browser speech is unavailable on this device. Use an Acerola cloud voice instead.';refreshVoiceOptions('cloud:marin');return}
      const u=new SpeechSynthesisUtterance('Hello. I am Acerola.');if(v)u.voice=v;speechSynthesis.cancel();speechSynthesis.speak(u);
    };
    $('#sync').onclick=()=>sync(true);
    $('#logout').onclick=async()=>{await db.auth.signOut();location.reload()}
  }
  async function sync(show){
    const {data:{session}}=await db.auth.getSession();
    if(!session)return;
    const uid=session.user.id;
    let local=[];
    try{local=JSON.parse(localStorage.getItem(CHAT_KEY)||'[]')}catch{}
    let syncErrors=0;
    for(const c of local){
      const {data:remote,error:conversationReadError}=await db.from('conversations').select('id').eq('id',c.id).eq('user_id',uid).maybeSingle();
      if(conversationReadError){syncErrors++;console.warn('Acerola conversation sync lookup failed:',conversationReadError);continue}
      if(!remote){
        const {error}=await db.from('conversations').insert({id:c.id,user_id:uid,title:String(c.title||'New chat').slice(0,100),created_at:new Date(c.updatedAt||Date.now()).toISOString(),updated_at:new Date(c.updatedAt||Date.now()).toISOString()});
        if(error){syncErrors++;console.warn('Acerola conversation sync insert failed:',error);continue}
      }else{
        const {error}=await db.from('conversations').update({title:String(c.title||'New chat').slice(0,100),updated_at:new Date(c.updatedAt||Date.now()).toISOString()}).eq('id',c.id).eq('user_id',uid);
        if(error){syncErrors++;console.warn('Acerola conversation sync update failed:',error);continue}
      }

      // Fetch existing message bodies in bounded pages, then deduplicate locally.
      // Never put message text into a PostgREST URL: long replies can exceed URL limits
      // and would also expose private message content in request logs.
      const existingMessages=[];
      let offset=0,readFailed=false;
      while(true){
        const {data,error}=await db.from('messages')
          .select('role,content')
          .eq('conversation_id',c.id)
          .eq('user_id',uid)
          .order('created_at',{ascending:true})
          .range(offset,offset+499);
        if(error){syncErrors++;readFailed=true;console.warn('Acerola message sync lookup failed:',error);break}
        const batch=Array.isArray(data)?data:[];
        existingMessages.push(...batch);
        if(batch.length<500)break;
        offset+=500;
      }
      if(readFailed)continue;

      const seen=new Set(existingMessages.map(m=>JSON.stringify([String(m.role||''),String(m.content||'')])));
      const pending=[];
      for(const m of c.messages||[]){
        const role=String(m.role||'user');
        const content=String(m.content||'').slice(0,20000);
        const key=JSON.stringify([role,content]);
        if(seen.has(key))continue;
        seen.add(key);
        const stamp=Number(m.at||c.updatedAt||Date.now());
        pending.push({conversation_id:c.id,user_id:uid,role,content,created_at:new Date(stamp).toISOString()});
      }
      if(pending.length){
        const {error}=await db.from('messages').insert(pending);
        if(error){syncErrors++;console.warn('Acerola message sync insert failed:',error)}
      }
    }
    if(show){
      const x=$('#accMsg');
      if(x)x.textContent=syncErrors?'Sync finished with some items not synced. Please try again.':'Sync complete.';
    }
  }
  // Persistent memory is owned by Agent Core -> gateway -> service-role path.
  // Browser code must never write directly to acerola_memory.
  // Use one delegated click handler. Multiple pointerup/click handlers used to
  // open the account sheet more than once on Android touch devices.
  const bindAccountButton=()=>{const b=document.getElementById('accountBtn');if(!b)return false;b.type='button';b.style.pointerEvents='auto';b.style.touchAction='manipulation';b.title='Acerola Account';b.setAttribute('aria-label','Open Acerola Account');return true};
document.addEventListener('click',e=>{const b=e.target?.closest?.('#accountBtn');if(!b)return;e.preventDefault();e.stopPropagation();open()},true);
  window.acerolaOpenAccount=open;
  if(!bindAccountButton()){let tries=0;const timer=setInterval(()=>{tries++;if(bindAccountButton()||tries>=30)clearInterval(timer)},250)}
  window.__acerolaAccountSystemReady=true
  db.auth.onAuthStateChange((_event,session)=>{if(session){window.dispatchEvent(new CustomEvent('acerola:account-ready',{detail:{userId:session.user.id}}));sync(false)}});
  setTimeout(()=>db.auth.getSession().then(({data:{session}})=>{if(session){sync(false);const p=location.pathname;if(p&&location.hash.includes('access_token'))setTimeout(()=>location.reload(),300)}}),300);
})();
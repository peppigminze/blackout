/* ================= Online-Bestenliste (peppigminze-Konto, pm-cloud.js) ================= */
//
// Einträge liegen in der gemeinsamen Datenbank unter apps/blackout/public/{uid}:
// { uid, name (= Benutzername), updatedAt, overall, w1..w4 }. Die Regeln prüfen Felder,
// Obergrenze (250 000) und dass Bestwerte nur steigen (firestore.rules, Repo nexus).
// Spielen geht ohne Konto. Wer auf die Liste will, meldet sich mit dem peppigminze-Konto an;
// die lokalen Bestwerte gehen dann automatisch mit.
const LB_LIMIT=20;
const LB_FIELDS=["overall","w1","w2","w3","w4"];

const LB=(()=>{
  let cloud=null,profile=null,state="loading",listeners=[];
  const emu=/[?&]emu\b/.test(location.search)&&/^(localhost|127\.0\.0\.1)$/.test(location.hostname)
    ?{auth:"http://127.0.0.1:9099",host:"127.0.0.1",port:8089}:undefined;
  const changed=()=>listeners.forEach(f=>{try{f();}catch(e){}});

  const ready=(typeof PMCloud==="undefined"?Promise.reject(new Error("pm-cloud fehlt")):PMCloud.init({app:"blackout",emulator:emu}))
    .then(c=>{
      cloud=c;
      c.onUser(()=>refresh());
    })
    .catch(()=>{state="offline";changed();});

  // Anmeldung und Profil neu lesen (auch nach dem Erstellen eines Kontos: das Profil entsteht erst nach der Anmeldung)
  let seq=0;
  async function refresh(){
    const my=++seq,u=cloud&&cloud.user;
    let p=null;
    if(u){try{p=await cloud.profile();}catch(e){p=null;}}
    if(my!==seq)return;
    profile=p;
    state=!u?"out":(p?"in":"noprofile");
    changed();
    if(state==="in")trySubmit();
  }
  function perWorldBest(wid){
    let m=0;
    for(const k in save.best)if(k.startsWith(wid+"-")&&save.best[k]>m)m=save.best[k];
    return m;
  }
  function localScores(){
    return{overall:save.highscore,w1:perWorldBest(1),w2:perWorldBest(2),w3:perWorldBest(3),w4:perWorldBest(4)};
  }
  function trySubmit(){
    if(state!=="in")return Promise.resolve(false);
    return cloud.board.submit(localScores()).catch(()=>false);
  }
  function fetchTop(scope){
    if(!cloud)return Promise.resolve(null);
    const field=scope==="overall"?"overall":"w"+scope;
    return cloud.board.top(field,LB_LIMIT).catch(()=>null);
  }
  function myScoreFor(scope){return scope==="overall"?save.highscore:perWorldBest(scope);}

  return{
    ready,refresh,trySubmit,fetchTop,myScoreFor,perWorldBest,
    state:()=>state,
    cloud:()=>cloud,
    profile:()=>profile,
    uid:()=>cloud&&cloud.user?cloud.user.uid:null,
    onChange:f=>listeners.push(f),
    async claim(handle){profile=await cloud.claimHandle(handle,handle);state="in";changed();trySubmit();}
  };
})();

/* ---- UI ---- */
let lbScope="overall",lbMode="login";
function lbFieldLabel(scope){return scope==="overall"?"Gesamt":worldById(scope).name;}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function lbErr(e){const c=LB.cloud();return c?c.errorText(e):String(e&&e.message||e);}
// Vorschlag für den Benutzernamen aus dem alten, lokalen Bestenlisten-Namen
function lbHandleHint(){return String(save.playerName||"").toLowerCase().replace(/[^a-z0-9._-]/g,"").slice(0,24);}

function renderAccount(){
  const el=document.getElementById("lbAccount");
  const st=LB.state();
  if(st==="loading"){el.innerHTML=`<div class="lb-msg">Verbinde…</div>`;return;}
  if(st==="offline"){el.innerHTML=`<div class="lb-msg">Die Bestenliste ist gerade nicht erreichbar. Spielen geht trotzdem, deine Bestwerte bleiben gespeichert.</div>`;return;}
  if(st==="in"){
    el.innerHTML=`<div class="row"><div class="who">Angemeldet als <b></b> · deine Bestwerte zählen automatisch.</div>
      <button class="btn ghost small" id="lbOut">Abmelden</button></div>`;
    el.querySelector(".who b").textContent=LB.profile().handle;
    document.getElementById("lbOut").onclick=()=>LB.cloud().signOut();
    return;
  }
  if(st==="noprofile"){
    el.innerHTML=`<div class="sub" style="margin-bottom:10px">Wähl einmal einen Benutzernamen. Er erscheint in der Bestenliste und gilt für alle peppigminze-Apps.</div>
      <input class="lb-input" id="lbHandle" maxlength="24" autocomplete="username" placeholder="Benutzername (a–z, 0–9, . _ -)" aria-label="Benutzername">
      <div class="lb-msg" id="lbMsg" role="status"></div>
      <div class="row"><button class="btn primary small" id="lbClaim">Benutzername wählen</button>
      <button class="btn ghost small" id="lbOut">Abmelden</button></div>`;
    document.getElementById("lbHandle").value=lbHandleHint();
    document.getElementById("lbOut").onclick=()=>LB.cloud().signOut();
    document.getElementById("lbClaim").onclick=async()=>{
      const msg=document.getElementById("lbMsg");msg.className="lb-msg";msg.textContent="Speichere…";
      try{await LB.claim(document.getElementById("lbHandle").value.trim().toLowerCase());}
      catch(e){msg.className="lb-msg err";msg.textContent=lbErr(e);}
    };
    return;
  }
  // abgemeldet
  const signup=lbMode==="signup";
  el.innerHTML=`<div class="sub" style="margin-bottom:10px">${signup
      ?"Erstell ein peppigminze-Konto. Es gilt für alle Apps auf peppigminze.com."
      :"Melde dich mit deinem peppigminze-Konto an, damit deine Bestwerte in die Liste kommen. Spielen geht auch ohne."}</div>
    <form id="lbForm" novalidate>
      <input class="lb-input" id="lbEmail" type="email" autocomplete="email" placeholder="E-Mail" aria-label="E-Mail">
      <input class="lb-input" id="lbPw" type="password" autocomplete="${signup?"new-password":"current-password"}" placeholder="Passwort" aria-label="Passwort">
      ${signup?`<input class="lb-input" id="lbHandle" maxlength="24" autocomplete="username" placeholder="Benutzername (a–z, 0–9, . _ -)" aria-label="Benutzername">`:""}
      <div class="lb-msg" id="lbMsg" role="status"></div>
      <div class="row">
        <button class="btn primary small" type="submit">${signup?"Konto erstellen":"Anmelden"}</button>
        <button class="lb-link" type="button" id="lbSwitch">${signup?"Ich habe schon ein Konto":"Neues Konto erstellen"}</button>
        ${signup?"":`<button class="lb-link" type="button" id="lbReset">Passwort vergessen</button>`}
      </div>
    </form>`;
  if(signup)document.getElementById("lbHandle").value=lbHandleHint();
  const msg=document.getElementById("lbMsg");
  const say=(t,err)=>{msg.className="lb-msg"+(err?" err":"");msg.textContent=t;};
  document.getElementById("lbSwitch").onclick=()=>{lbMode=signup?"login":"signup";renderAccount();};
  if(!signup)document.getElementById("lbReset").onclick=async()=>{
    const email=document.getElementById("lbEmail").value;
    if(!email.trim()){say("Gib zuerst deine E-Mail-Adresse ein.",true);return;}
    try{await LB.cloud().resetPassword(email);say("Wir haben dir eine E-Mail zum Zurücksetzen geschickt.");}
    catch(e){say(lbErr(e),true);}
  };
  document.getElementById("lbForm").onsubmit=async ev=>{
    ev.preventDefault();
    const email=document.getElementById("lbEmail").value,pw=document.getElementById("lbPw").value;
    say(signup?"Erstelle Konto…":"Melde an…");
    try{
      if(signup){const h=document.getElementById("lbHandle").value.trim().toLowerCase();await LB.cloud().signUp(email,pw,{handle:h,displayName:h});await LB.refresh();}
      else await LB.cloud().signIn(email,pw);
    }catch(e){say(lbErr(e),true);}
  };
}

function buildLeaderboardTabs(active){
  const el=document.getElementById("lbTabs");el.innerHTML="";
  ["overall",1,2,3,4].forEach(sc=>{
    const b=document.createElement("button");
    b.className="btn small"+(sc===active?" primary":" ghost");
    b.textContent=lbFieldLabel(sc);
    b.onclick=()=>renderLeaderboard(sc);
    el.appendChild(b);
  });
}

function renderLeaderboard(scope){
  lbScope=scope;
  buildLeaderboardTabs(scope);
  const listEl=document.getElementById("lbList"),mineEl=document.getElementById("lbMineRow");
  const note=t=>`<div style="color:var(--muted);font-size:13px;padding:10px 0;">${t}</div>`;
  listEl.innerHTML=note("Lädt…");
  mineEl.innerHTML="";
  LB.fetchTop(scope).then(rows=>{
    if(scope!==lbScope)return;
    if(rows===null){listEl.innerHTML=note("Die Bestenliste ist gerade nicht erreichbar.");return;}
    listEl.innerHTML=rows.length?"":note("Noch keine Einträge — sei der/die Erste!");
    const uid=LB.uid(),field=scope==="overall"?"overall":"w"+scope;
    let mineInTop=false;
    rows.forEach((r,i)=>{
      const mine=!!uid&&r.id===uid;if(mine)mineInTop=true;
      const row=document.createElement("div");
      row.style.cssText=`display:flex;align-items:center;justify-content:space-between;padding:9px 14px;border-radius:10px;
        background:${mine?"linear-gradient(90deg,#1a3350,#0d1a2c)":"#0d1424"};border:1px solid ${mine?"var(--cyan)":"var(--line)"};`;
      row.innerHTML=`<span style="color:var(--muted);width:28px;">#${i+1}</span>
        <span style="flex:1;color:${mine?"var(--cyan)":"var(--text)"};font-weight:${mine?700:400};">${escapeHtml(r.name||"???")}</span>
        <span style="font-variant-numeric:tabular-nums;">${(Number(r[field])||0).toLocaleString("de-CH")}</span>`;
      listEl.appendChild(row);
    });
    const myScore=LB.myScoreFor(scope);
    if(LB.state()==="in"&&!mineInTop&&myScore>0){
      mineEl.innerHTML=`<div style="color:var(--muted);font-size:12px;margin-bottom:6px;">Dein bestes Ergebnis (ausserhalb der Top ${LB_LIMIT}):</div>
        <div style="display:flex;align-items:center;justify-content:space-between;padding:9px 14px;border-radius:10px;background:#0d1424;border:1px solid var(--cyan);">
          <span style="flex:1;color:var(--cyan);font-weight:700;">${escapeHtml(LB.profile().handle)}</span>
          <span style="font-variant-numeric:tabular-nums;">${myScore.toLocaleString("de-CH")}</span>
        </div>`;
    }
  });
}

function lbVisible(){return document.getElementById("scr-leaderboard").classList.contains("active");}
LB.onChange(()=>{if(lbVisible()){renderAccount();renderLeaderboard(lbScope);}});

function openLeaderboard(){
  renderAccount();
  renderLeaderboard("overall");
  showScreen("leaderboard");
}

document.getElementById("btnLeaderboard").onclick=()=>openLeaderboard();


const C = window.FAB_CONFIG;
// MODE ÉQUIPE : aucun compte administrateur ni identifiant Fabien fixe.
let db, me, myProfile=null, isFabienAdmin=true, members=[], availability=[], jobs=[], participants=[], dayNotes=[], monthOffset=0, selectedDay=null, channel=null;
let availabilityTargetId=null;

// Suivi des invitations déjà vues : initialisé avant le premier refresh().
let invitesLoadedOnce=false;
let seenInviteIds=new Set();

const $ = id => document.getElementById(id);
const dateISO = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const today = () => { const d=new Date(); d.setHours(0,0,0,0); return d; };
const monday = d => { d=new Date(d); d.setDate(d.getDate()-(d.getDay()+6)%7); return d; };
const esc = s => String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

function toast(t) {
  $('toast').textContent=t;
  $('toast').style.display='block';
  setTimeout(()=>$('toast').style.display='none',2600);
}

function showPanel(id) {
  ['availability','job','requests','team','daynotePanel'].forEach(x=>$(x).hidden=x!==id);
  const home=!id || id==='calendar';
  const actionSection=document.querySelector('.action-section');
  if(actionSection) actionSection.hidden=!home;
  const upcomingSection=document.querySelector('.upcoming');
  if(upcomingSection) upcomingSection.hidden=!home;
}

function memberName(id) {
  if(id===me?.id && myProfile?.display_name) return myProfile.display_name;
  return members.find(m=>m.user_id===id)?.display_name||'Tondeur';
}

function jobConfirmed(jobId) {
  const rows=participants.filter(p=>p.job_id===jobId);
  // Le créateur est accepté d'office, mais les invités doivent tous répondre
  // positivement avant que le chantier soit affiché comme confirmé en bleu.
  return rows.length>0 && rows.every(p=>p.status==='accepted');
}

function dayStatus(uid,day) {
  const target=uid||me?.id;
  const confirmed=jobs.some(j=>j.day===day&&j.status!=='cancelled'&&jobConfirmed(j.id)&&participants.some(p=>p.job_id===j.id&&p.user_id===target&&p.status==='accepted'));
  if(confirmed)return 'busy';
  const record=availability.find(a=>a.user_id===target&&a.day===day);
  return record?.status==='validated'?'busy':(record?.status||'available');
}

function dayLimitLetter(day,uid) {
  const record=availability.find(a=>a.user_id===(uid||me?.id)&&a.day===day);
  const value=(record?.note||'').trim().toUpperCase();
  return value==='S'?'S':'M';
}

function acceptedNames(day) {
  const names=[];
  jobs.filter(j=>j.day===day&&j.status!=='cancelled').forEach(j=>participants.filter(p=>p.job_id===j.id&&p.status==='accepted').forEach(p=>{
    const name=memberName(p.user_id); if(!names.includes(name))names.push(name);
  }));
  return names;
}

async function init() {
  try {
    if(!C || !C.SUPABASE_URL || C.SUPABASE_URL.includes('VOTRE-')) {
      $('msg').textContent='Configure Supabase dans config.js avant la mise en service.';
      return;
    }

    db=supabase.createClient(C.SUPABASE_URL,C.SUPABASE_ANON_KEY,{
      auth:{persistSession:true,autoRefreshToken:true}
    });

    const {data:{session},error}=await db.auth.getSession();
    if(error) throw error;

    if(session) {
      const {data:profile,error:profileError}=await db
        .from('team_members').select('display_name')
        .eq('user_id',session.user.id).maybeSingle();
      if(profileError) throw profileError;
      if(profile) {
        $('memberName').value=profile.display_name || '';
        $('loginTitle').textContent='Content de te revoir !';
        $('loginIntro').textContent='Entre ton code PIN pour ouvrir le planning.';
        $('loginBtn').textContent='OUVRIR LE PLANNING →';
      }
    }

    // Ne pas ouvrir automatiquement le planning sur SIGNED_IN.
    // La session anonyme est créée avant la validation du code et du profil.
    // Le flux loginBtn ouvre le planning une seule fois après validation de connexion.
    db.auth.onAuthStateChange((event)=>{
      if(event==='SIGNED_OUT') {
        me=null;
        myProfile=null;
        isFabienAdmin=false;
        location.reload();
      }
    });
  } catch(e) {
    $('msg').textContent='Erreur de démarrage : '+(e.message||e);
  }
}

async function enter(user) {
  me=user;
  $('login').hidden=true;
  $('app').hidden=false;
  $('logout').hidden=false;
  applyRolePermissions();
  await refresh();
  applyRolePermissions();
  subscribeRealtime();
}

async function refresh() {
  const from=dateISO(today()),to=new Date(today());
  to.setDate(to.getDate()+60);

  const {data:ownProfile,error:ownProfileError}=await db
    .from('team_members').select('user_id,display_name,active')
    .eq('user_id',me.id).maybeSingle();
  if(ownProfileError) {
    toast('Impossible de lire ton profil : '+ownProfileError.message);
    return;
  }
  myProfile=ownProfile;
  if(myProfile?.display_name && $('myname')) {
  $('myname').textContent = myProfile.display_name;
  }
  if(!myProfile || myProfile.active===false) {
    toast('Ton accès à cette équipe a été désactivé ou ton profil est introuvable.');
    await db.auth.signOut();
    return;
  }

  const [m,a,j,p,n]=await Promise.all([
    db.from('team_members').select('*').order('display_name'),
    db.from('availability').select('*').gte('day',from).lte('day',dateISO(to)),
    db.from('jobs').select('*').gte('day',from).lte('day',dateISO(to)).order('day'),
    db.from('job_participants').select('*'),
    db.from('day_notes').select('*').gte('day',from).lte('day',dateISO(to))
  ]);

  for(const [name,res] of [['équipe',m],['disponibilités',a],['chantiers',j],['participants',p],['commentaires',n]]) {
    if(res.error) {
      toast('Erreur '+name+': '+res.error.message);
      return;
    }
  }

  members=(m.data||[]).filter(x=>x.active!==false);
  availability=a.data||[];
  jobs=j.data||[];
  participants=p.data||[];
  dayNotes=n.data||[];

  const pendingInvites=participants.filter(x=>x.user_id===me.id&&x.status==='invited');
  const pendingIds=new Set(pendingInvites.map(x=>x.id));
  if(invitesLoadedOnce) {
    const fresh=pendingInvites.filter(x=>!seenInviteIds.has(x.id));
    if(fresh.length) {
      toast(fresh.length===1?'Nouvelle invitation de chantier reçue !':fresh.length+' nouvelles invitations reçues !');
    }
  } else if(pendingInvites.length) {
    toast('Tu as '+pendingInvites.length+' invitation(s) à confirmer.');
  }
  seenInviteIds=pendingIds;
  invitesLoadedOnce=true;

  const mine=members.find(x=>x.user_id===me.id)||myProfile;
  $('myname').textContent=mine?.display_name||'Profil introuvable';
  applyRolePermissions();
  render();
  renderTeam();
}

function subscribeRealtime() {
  if(channel)db.removeChannel(channel);

  channel=db.channel('fab-planning-live')
    .on('postgres_changes',{event:'*',schema:'public',table:'team_members'},()=>refresh())
    .on('postgres_changes',{event:'*',schema:'public',table:'availability'},()=>refresh())
    .on('postgres_changes',{event:'*',schema:'public',table:'jobs'},()=>refresh())
    .on('postgres_changes',{event:'*',schema:'public',table:'job_participants'},()=>refresh())
    .on('postgres_changes',{event:'*',schema:'public',table:'day_notes'},()=>refresh())
    .subscribe(status=>{
      if(status==='SUBSCRIBED')toast('Synchronisation en direct activée');
    });
}

function render() {
  drawCalendar();
  renderRequests();
  renderJobs();
  const pending=participants.filter(p=>p.user_id===me.id&&p.status==='invited').length;
  $('statpending').textContent=pending;
  ['pendingBadge','pendingMenuBadge'].forEach(id=>{
    const badge=$(id);
    if(badge) {
      badge.textContent=pending;
      badge.hidden=pending===0;
    }
  });
  const pendingCard=$('pendingCard');
  if(pendingCard) {
    pendingCard.classList.toggle('has-pending',pending>0);
    pendingCard.setAttribute('aria-label',pending+' invitation(s) à voir');
  }
  const day=dateISO(today());
  $('statfree').textContent=['available','limited'].includes(dayStatus(me?.id,day))?'1':'0';
}

function drawCalendar() {
  const base=today();
  const month=new Date(base.getFullYear(),base.getMonth()+monthOffset,1);
  const year=month.getFullYear();
  const monthIndex=month.getMonth();
  const firstDay=new Date(year,monthIndex,1);
  const lastDay=new Date(year,monthIndex+1,0);
  const offset=(firstDay.getDay()+6)%7;
  const totalCells=Math.ceil((offset+lastDay.getDate())/7)*7;

  $('weeklabel').textContent=month.toLocaleDateString('fr-FR',{month:'long',year:'numeric'});
  $('calendar').innerHTML='';
  $('calendar').style.gridTemplateColumns='repeat(7,minmax(0,1fr))';

  ['LUN.','MAR.','MER.','JEU.','VEN.','SAM.','DIM.'].forEach(name=>{
    const head=document.createElement('div');
    head.className='calendar-weekday';
    head.textContent=name;
    $('calendar').append(head);
  });

  for(let cell=0;cell<totalCells;cell++) {
    const dayNumber=cell-offset+1;
    if(dayNumber<1 || dayNumber>lastDay.getDate()) {
      const blank=document.createElement('div');
      blank.className='day-empty';
      $('calendar').append(blank);
      continue;
    }

    const d=new Date(year,monthIndex,dayNumber);
    const iso=dateISO(d);
    const el=document.createElement('div');
    el.className='day'+(iso===dateISO(today())?' today':'')+(iso===selectedDay?' selected':'');
    el.innerHTML=`<div class="num">${dayNumber}</div>`;

    // Calendrier commun : les statuts de tous les membres sont représentés.
    const colors={available:'#286b35',limited:'#b68a16',unavailable:'#8f302c',busy:'#245f9c'};
    const teamDay=members.map(member=>({member,status:dayStatus(member.user_id,iso)}));
    const distinct=[...new Set(teamDay.map(x=>x.status))];
    if(distinct.length<=1) {
      el.classList.add('focus-'+(distinct[0]||'available'));
    } else {
      el.classList.add('focus-mixed');
      const segments=teamDay.map((x,index)=>{
        const start=Math.round(index/teamDay.length*100);
        const end=Math.round((index+1)/teamDay.length*100);
        return `${colors[x.status]||colors.available} ${start}% ${end}%`;
      });
      el.style.background=`linear-gradient(135deg,${segments.join(',')})`;
      el.style.borderColor='#b8d86a';
      el.style.color='#fff';
    }
    const changed=teamDay.filter(x=>x.status!=='available');
    if(changed.length) {
      const badge=document.createElement('div');
      badge.className='day-team-summary';
      badge.textContent=changed.length+'/'+teamDay.length;
      el.append(badge);
    }
    if(distinct.length===1 && distinct[0]==='busy') {
      const label=document.createElement('div');
      label.className='day-participants';
      label.textContent=acceptedNames(iso).join(', ')||'CHANTIER';
      el.append(label);
    } else if(distinct.length===1 && distinct[0]==='limited') {
      const label=document.createElement('div');
      label.className='day-limit';
      label.textContent=teamDay.map(x=>dayLimitLetter(iso,x.member.user_id)).join('/');
      el.append(label);
    }

    if(dayNotes.some(n=>n.day===iso)) {
      const chip=document.createElement('div');
      chip.className='daynote-chip';
      chip.textContent='✎ Note';
      el.append(chip);
    }

    el.onclick=()=>openDayActions(iso);
    $('calendar').append(el);
  }

  $('range30').classList.add('active');
}
function openDayActions(day) {
  selectedDay=day;
  const label=new Date(day+'T12:00:00').toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long'});
  $('dayActionTitle').textContent=label;
  const jobsToday=jobs.filter(j=>j.day===day&&j.status!=='cancelled');
  $('dayJobsPreview').innerHTML=jobsToday.length?'<b>Chantiers prévus</b>'+jobsToday.map(j=>{
    const rows=participants.filter(p=>p.job_id===j.id);
    const accepted=rows.filter(p=>p.status==='accepted').map(p=>memberName(p.user_id));
    const waiting=rows.filter(p=>p.status==='invited').map(p=>memberName(p.user_id));
    const declined=rows.filter(p=>p.status==='declined').map(p=>memberName(p.user_id));
    const state=jobConfirmed(j.id)?'CHANTIER CONFIRMÉ':'EN ATTENTE DE RÉPONSES';
    return `<div class="day-job-entry"><b>${esc(j.title)}</b><small>${esc(state)} · proposé par ${esc(memberName(j.created_by))}</small>${accepted.length?`<p>Accepté : ${accepted.map(esc).join(', ')}</p>`:''}${waiting.length?`<p class="pending-text">À confirmer : ${waiting.map(esc).join(', ')}</p>`:''}${declined.length?`<p class="declined-text">Indisponible : ${declined.map(esc).join(', ')}</p>`:''}${j.note?`<p>${esc(j.note)}</p>`:''}</div>`;
  }).join(''):'<p class="muted">Aucun chantier prévu.</p>';
  const teamStatusHtml=members.map(m=>{
    const st=dayStatus(m.user_id,day);
    const label=st==='available'?'Disponible':st==='limited'?'Limité '+dayLimitLetter(day,m.user_id):st==='unavailable'?'Indisponible':st==='busy'?'Chantier':'Disponible';
    return `<div class="team-day-status"><span>${esc(m.display_name)}</span><b>${esc(label)}</b></div>`;
  }).join('');
  let teamPanel=$('dayTeamAvailability');
  if(!teamPanel) {
    teamPanel=document.createElement('div');
    teamPanel.id='dayTeamAvailability';
    $('dayJobsPreview').parentNode.insertBefore(teamPanel,$('dayJobsPreview'));
  }
  teamPanel.innerHTML='<b>Disponibilités de l’équipe</b>'+teamStatusHtml;
  availabilityTargetId=me?.id||null;
  let targetPicker=$('availabilityTargetPicker');
  if(!targetPicker) {
    targetPicker=document.createElement('label');
    targetPicker.id='availabilityTargetPicker';
    targetPicker.innerHTML='Modifier les disponibilités de : <select id="availabilityTargetSelect"></select>';
    teamPanel.append(targetPicker);
  }
  const targetSelect=$('availabilityTargetSelect');
  targetSelect.innerHTML=members.map(m=>`<option value="${esc(m.user_id)}" ${m.user_id===me?.id?'selected':''}>${esc(m.display_name)}</option>`).join('');
  targetSelect.onchange=()=>{availabilityTargetId=targetSelect.value;drawCalendar();};
  document.querySelectorAll('[data-daystatus]').forEach(b=>{b.hidden=false;});
  $('dayActionMenu').hidden=false;
  $('mainMenu').hidden=true;
  $('menuToggle').setAttribute('aria-expanded','false');
}

async function setDayStatus(choice) {
  if(!me?.id)return toast('Connecte-toi pour modifier tes disponibilités.');
  
  if(!selectedDay)return;
  const status=choice.startsWith('limited')?'limited':choice;
  const note=choice==='limitedS'?'S':choice==='limitedM'?'M':'';
  const targetUserId=availabilityTargetId||me.id;
  const previous=availability.findIndex(a=>a.user_id===targetUserId&&a.day===selectedDay);
  if(!members.some(m=>m.user_id===targetUserId)) return toast('Membre introuvable.');
  const optimistic={user_id:targetUserId,day:selectedDay,status,note};
  if(previous>=0)availability[previous]=optimistic; else availability.push(optimistic);
  drawCalendar(); // mise à jour visuelle immédiate, sans changer de page
  const {error}=await db.from('availability').upsert(optimistic,{onConflict:'user_id,day'});
  if(error){ if(previous>=0)availability.splice(previous,1); else availability=availability.filter(a=>!(a.user_id===targetUserId&&a.day===selectedDay)); await refresh(); return toast('Disponibilité non enregistrée : '+error.message); }
  $('dayActionMenu').hidden=true;
  toast('Couleur de la journée mise à jour');
  await refresh();
}

function pillSet(el,m,s) {
  el.textContent=m.display_name.split(' ')[0]+' '+({available:'LIBRE',limited:'LIMITÉ',unavailable:'ABSENT',busy:'CHANTIER',unknown:'?'}[s]||'?');
}

function openDayNote(day) {
  selectedDay=day;
  const note=dayNotes.find(n=>n.day===day);
  $('selectedDayLabel').textContent=new Date(day+'T12:00:00').toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long'});
  $('daynoteText').value=note?.comment||'';
  $('daynoteHistory').innerHTML=note?`<p class="muted">Dernière modification par ${esc(memberName(note.updated_by))} · ${new Date(note.updated_at).toLocaleString('fr-FR')}</p>`:'<p class="muted">Aucun commentaire pour cette journée.</p>';
  drawCalendar();
  showPanel('daynotePanel');
}

async function saveDayNote() {
  const comment=$('daynoteText').value.trim();
  if(!selectedDay)return;

  const {error}=await db.from('day_notes').upsert({
    day:selectedDay,
    comment,
    updated_by:me.id,
    updated_at:new Date().toISOString()
  },{onConflict:'day'});

  if(error) {
    toast('Commentaire non enregistré : '+error.message);
    return;
  }

  toast('Commentaire de la journée enregistré');
  showPanel('');
  await refresh();
}

function renderRequests() {
  const mine=participants.filter(p=>p.user_id===me.id&&p.status==='invited');
  $('requestlist').innerHTML=mine.length?'':'<p class="muted">Aucune invitation en attente 👍</p>';

  mine.forEach(p=>{
    const j=jobs.find(x=>x.id===p.job_id);
    if(!j)return;
    const proposer=memberName(j.created_by);
    const c=document.createElement('div');
    c.className='card invitation-card';
    c.innerHTML=`<div class="invitation-tag">🔔 INVITATION À CONFIRMER</div><h3>🐑 ${esc(j.title)}</h3><p>📅 ${esc(new Date(j.day+'T12:00:00').toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long',year:'numeric'}))}</p><p>Proposé par <b>${esc(proposer)}</b></p>${j.note?`<p>📝 ${esc(j.note)}</p>`:''}<div class="card-actions"><button class="accept">✓ J'ACCEPTE</button><button class="reject">✕ INDISPONIBLE</button></div>`;
    c.querySelector('.accept').onclick=()=>answer(p.id,'accepted');
    c.querySelector('.reject').onclick=()=>answer(p.id,'declined');
    $('requestlist').append(c);
  });
}

function renderJobs() {
  const list=jobs.filter(j=>j.day>=dateISO(today())).slice(0,12);
  $('joblist').innerHTML=list.length?'':'<p class="muted">Pas encore de chantier programmé.</p>';

  list.forEach(j=>{
    const ps=participants.filter(p=>p.job_id===j.id);
    const names=ps.filter(p=>p.status==='accepted').map(p=>memberName(p.user_id));
    const c=document.createElement('div');
    c.className='card';
    c.innerHTML=`<h3>🐑 ${esc(j.title)}</h3><p>${esc(j.day)}</p><p><b>${jobConfirmed(j.id)?'🔵 CONFIRMÉ':'🟡 EN ATTENTE DES RÉPONSES'}</b></p><p>✂️ ${names.map(esc).join(' · ')||'En attente des réponses'}</p>${j.note?`<p>📝 ${esc(j.note)}</p>`:''}<div class="card-actions"><button class="reject delete-job">🗑 SUPPRIMER LE CHANTIER</button></div>`;
    const del=c.querySelector('.delete-job');
    if(del)del.onclick=()=>deleteJob(j.id,j.title);
    $('joblist').append(c);
  });
}

function applyRolePermissions() {
  document.querySelectorAll('[data-daystatus]').forEach(b=>{b.hidden=false;});
  const availabilityMenu=document.querySelector('[data-panel="availability"]');
  if(availabilityMenu) availabilityMenu.hidden=false;
}

function renderTeam() {
  // Ne jamais dédupliquer sur le prénom : deux membres peuvent avoir le même nom.
  const ordered=[...members].sort((a,b)=>(a.user_id===me.id?-1:0)-(b.user_id===me.id?-1:0));
  $('teamlist').innerHTML=ordered.map(m=>`<div class="card team-member-card"><div><h3>✂️ ${esc(m.display_name)} ${m.user_id===me.id?'· MOI':''}</h3><p>Compte actif de l’équipe</p></div>${m.user_id===me.id?'':'<button class="reject remove-member" data-user="'+esc(m.user_id)+'" data-name="'+esc(m.display_name)+'">Retirer</button>'}</div>`).join('')||'<p class="muted">Aucun membre.</p>';
  document.querySelectorAll('.remove-member').forEach(btn=>btn.onclick=()=>removeMember(btn.dataset.user,btn.dataset.name));
}

async function deleteJob(id,title) {
  if(!confirm(`Supprimer définitivement le chantier « ${title} » ?`))return;
  const {error}=await db.from('jobs').delete().eq('id',id);
  if(error)return toast('Suppression impossible : '+error.message);
  toast('Chantier supprimé'); await refresh();
}

async function removeMember(userId,name) {
  if(!confirm(`Retirer ${name} de l'équipe ? Son accès au planning sera coupé. Les anciennes données de chantier seront conservées.`))return;
  const {error}=await db.rpc('remove_team_member',{target_user_id:userId});
  if(error)return toast('Retrait impossible : '+error.message+' — vérifie le SQL de mise à jour.');
  toast(name+' retiré de l’équipe'); await refresh();
}

async function answer(id,status) {
  const {error}=await db.from('job_participants').update({
    status,
    responded_at:new Date().toISOString()
  }).eq('id',id).eq('user_id',me.id);

  if(error)toast(error.message);
  else {
    toast(status==='accepted'?'Présence confirmée !':'Invitation refusée');
    await refresh();
  }
}

$('loginBtn').onclick=async()=>{
  const name=$('memberName').value.trim();
  const pin=$('memberPin').value.trim();
  const msg=$('msg');

  if(!/^\d{4}$/.test(pin)) {
    msg.textContent='Le code PIN doit contenir exactement 4 chiffres.';
    return;
  }
  if(!db) {
    msg.textContent='Connexion à Supabase non initialisée. Recharge l’application.';
    return;
  }

  const btn=$('loginBtn');
  btn.disabled=true;
  msg.textContent='Connexion en cours…';

  try {
    let {data:{session},error}=await db.auth.getSession();
    if(error) throw error;

    if(!session) {
      const signed=await db.auth.signInAnonymously();
      if(signed.error) throw signed.error;
      session=signed.data.session;
    }
    if(!session || !session.user) throw new Error('Supabase n’a pas créé de session.');

    const uid=session.user.id;
    const {data:profile,error:profileError}=await db
      .from('team_members').select('user_id,display_name,active')
      .eq('user_id',uid).maybeSingle();
    if(profileError) throw profileError;

    const pinKey='best-ouest-pin:'+uid;
    const savedPin=localStorage.getItem(pinKey);

    // MODE ÉQUIPE OUVERTE : tout membre connecté dispose des commandes de gestion.
    // Les protections de données sont appliquées par les policies Supabase
    // limitées au rôle authenticated (sessions de l'application).
    isFabienAdmin=true;

    if(profile) {
      if(profile.active===false) throw new Error('Ce compte a été retiré de l’équipe. Contacte Fabien.');
      myProfile=profile;
      if(savedPin && savedPin!==pin) throw new Error('Code PIN incorrect.');
      if(!savedPin) localStorage.setItem(pinKey,pin);
      if(!name) throw new Error('Entre ton prénom.');
      if(name !== profile.display_name) {
        const {error:renameError}=await db.from('team_members')
          .update({display_name:name})
          .eq('user_id',uid);
        if(renameError) throw renameError;
      }
    } else {
      if(!name) throw new Error('Entre ton prénom pour créer ton profil.');
      const {error:insertError}=await db.from('team_members').insert({
        user_id:uid,
        display_name:name
      });
      if(insertError) throw insertError;
      myProfile={user_id:uid,display_name:name};
      localStorage.setItem(pinKey,pin);
    }

    msg.textContent='Profil validé, ouverture du planning…';
    await enter(session.user);
  } catch(e) {
    msg.textContent=e.message||'Connexion impossible.';
  } finally {
    btn.disabled=false;
  }
};

$('logout').onclick=()=>{
  // Conserver la session anonyme persistante sur ce téléphone.
  // Ne pas faire signOut : cela génère un nouvel auth.uid et un profil doublon.
  isFabienAdmin=true;
  me=null;
  myProfile=null;
  $('app').hidden=true;
  $('login').hidden=false;
  $('logout').hidden=true;
  $('memberPin').value='';
  $('loginTitle').textContent='Te revoilà !';
  $('loginIntro').textContent='Entre ton code PIN pour ouvrir le planning.';
  $('loginBtn').textContent='OUVRIR LE PLANNING →';
  $('msg').textContent='';
};
$('prev').onclick=()=>{monthOffset--;drawCalendar()};
$('next').onclick=()=>{monthOffset++;drawCalendar()};
$('range30').onclick=()=>{monthOffset=0;drawCalendar()};


document.querySelectorAll('[data-panel]').forEach(b=>{
  b.onclick=()=>{
    const id=b.dataset.panel;
    showPanel(id);
    $('mainMenu').hidden=true;
    $('menuToggle').setAttribute('aria-expanded','false');

    if(id==='calendar') {
      $('dayActionMenu').hidden=true;
      $('weeklabel').scrollIntoView({behavior:'smooth',block:'start'});
    }

    if(id==='availability') {
      $('adate').value=selectedDay||dateISO(today());
      $('astatus').value='available';
      $('limitPeriod').value='M';
      $('limitLabel').hidden=true;
    }

    if(id==='job') {
      $('jdate').value=selectedDay||dateISO(today());
      $('memberchecks').innerHTML=members.filter(m=>m.user_id!==me.id).map(m=>`<label class="member-option"><input type="checkbox" value="${esc(m.user_id)}"><span>${esc(m.display_name)}</span></label>`).join('')||'<p class="muted">Ajoute d’abord les autres membres.</p>';
      $('participantDropdown').hidden=true;
      $('participantToggle').setAttribute('aria-expanded','false');
      updateParticipantPicker();
    }
  };
});

document.querySelectorAll('[data-back]').forEach(b=>b.onclick=()=>showPanel(''));

$('astatus').onchange=()=>{$('limitLabel').hidden=$('astatus').value!=='limited';};
$('saveA').onclick=async()=>{
  if(!me?.id)return toast('Connecte-toi pour enregistrer tes disponibilités.');
  const day=$('adate').value;
  if(!day)return toast('Choisis une date');
  const status=$('astatus').value;
  const note=status==='limited'?$('limitPeriod').value:'';
  const {error}=await db.from('availability').upsert({user_id:me.id,day,status,note},{onConflict:'user_id,day'});
  if(error)toast('Disponibilité non enregistrée : '+error.message);
  else {
    toast('Disponibilité enregistrée');
    showPanel('');
    await refresh();
  }
};

function updateParticipantPicker() {
  const checked=[...document.querySelectorAll('#memberchecks input:checked')];
  const count=checked.length;
  $('participantCount').textContent=count+' sélectionné'+(count>1?'s':'');
  $('participantSummary').textContent=count
    ? checked.map(input=>input.closest('label')?.querySelector('span')?.textContent||'').filter(Boolean).join(', ')
    : 'Sélectionner les participants';
}

$('participantToggle').onclick=()=>{
  const dropdown=$('participantDropdown');
  dropdown.hidden=!dropdown.hidden;
  $('participantToggle').setAttribute('aria-expanded',String(!dropdown.hidden));
};
$('memberchecks').addEventListener('change',event=>{
  if(event.target.matches('input[type="checkbox"]'))updateParticipantPicker();
});

$('createJob').onclick=async()=>{
  const title=$('jname').value.trim();
  const day=$('jdate').value;
  const button=$('createJob');
  const start='08:00';
  const end='17:00';

  if(!title||!day)return toast('Vérifie le nom et la date');
  if(!me?.id)return toast('Reconnecte-toi avant de proposer un chantier.');

  const selected=[...new Set([...document.querySelectorAll('#memberchecks input:checked')].map(x=>x.value).filter(id=>id && id!==me.id))];
  button.disabled=true;
  button.textContent='ENVOI EN COURS…';

  try {
    const {data:job,error}=await db.from('jobs').insert({
      created_by:me.id,
      title,
      day,
      start_time:start,
      end_time:end,
      note:$('jnote').value.trim(),
      status:'scheduled'
    }).select().single();

    if(error)throw new Error('Création du chantier impossible : '+error.message);
    if(!job?.id)throw new Error('Supabase n’a pas retourné le chantier créé.');

    const rows=[
      {job_id:job.id,user_id:me.id,status:'accepted'},
      ...selected.map(user_id=>({job_id:job.id,user_id,status:'invited'}))
    ];
    const result=await db.from('job_participants').insert(rows);

    if(result.error) {
      // Ne pas laisser un chantier orphelin qui semblerait confirmé.
      await db.from('jobs').update({status:'cancelled'}).eq('id',job.id).eq('created_by',me.id);
      throw new Error('Le chantier a été créé mais les invitations n’ont pas été enregistrées : '+result.error.message+'. Vérifie les droits SQL des invitations.');
    }

    toast(selected.length
      ? 'Chantier créé : '+selected.length+' invitation(s) envoyée(s).'
      : 'Chantier créé. Tu n’as sélectionné aucun autre tondeur.');
    $('jname').value='';
    $('jnote').value='';
    showPanel('');
    await refresh();
  } catch(error) {
    toast(error.message||'Erreur lors de la création du chantier.');
  } finally {
    button.disabled=false;
    button.innerHTML='ENVOYER LES INVITATIONS <span>→</span>';
  }
};


$('pendingCard').onclick=()=>showPanel('requests');
$('pendingCard').onkeydown=event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();showPanel('requests');}};
$('menuToggle').onclick=(event)=>{
  event.stopPropagation();
  const opening=$('mainMenu').hidden;
  $('mainMenu').hidden=!opening;
  $('menuToggle').setAttribute('aria-expanded',String(opening));
};
document.addEventListener('click',event=>{
  if(!$('mainMenu').hidden && !event.target.closest('#mainMenu') && !event.target.closest('#menuToggle')) {
    $('mainMenu').hidden=true;
    $('menuToggle').setAttribute('aria-expanded','false');
  }
});
$('closeDayMenu').onclick=()=>{$('dayActionMenu').hidden=true;};
document.querySelectorAll('[data-daystatus]').forEach(b=>b.onclick=()=>setDayStatus(b.dataset.daystatus));
$('dayProposeJob').onclick=()=>{
  $('dayActionMenu').hidden=true;
  showPanel('job');
  $('jdate').value=selectedDay;
  $('memberchecks').innerHTML=members.filter(m=>m.user_id!==me.id).map(m=>`<label class="member-option"><input type="checkbox" value="${m.user_id}"><span>${esc(m.display_name)}</span></label>`).join('')||'<p class="muted">Ajoute d’abord les autres membres.</p>';
};
$('dayViewNotes').onclick=()=>{ $('dayActionMenu').hidden=true; openDayNote(selectedDay); };

$('saveDayNote').onclick=saveDayNote;

init();

/* Explicit report-to-memory follow-up. No AI request or plan mutation. */
let pfFollowupDialog=null;
async function pfFollowupId(reportId,action){
 const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(['benfitness-report-action-v1',reportId,action]))));
 bytes[6]=(bytes[6]&15)|128;bytes[8]=(bytes[8]&63)|128;
 const hex=Array.from(bytes.slice(0,16),n=>n.toString(16).padStart(2,'0')).join('');
 return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20,32)].join('-');
}
function pfFollowupActions(report){
 const section=acSections(report)?.find(s=>s.title==='Jouw acties');
 return [...new Set((section?.body||'').split(/\r?\n/).filter(l=>/^\s*[-*]\s+/.test(l)).map(l=>l.replace(/^\s*[-*]\s+/,'').trim()).filter(Boolean))].slice(0,3);
}
async function pfFollowupOpen(r,action){
 if(!bfToken||!bcOwner||!r.id||r.status!=='completed'||!action)return;
 if(pfFollowupDialog?.sheet.isConnected)return;
 const owner=bcOwner,gen=bfGeneration;
 const content='Advies '+String(r.period_end||'')+': '+action;
 if(content.length>600){alert('Dit advies is te lang voor het coachgeheugen. Sla een eigen samenvatting op via Coach.');return}
 const {sheet,close}=modal('Advies opvolgen uit rapport');pfFollowupDialog={sheet,close};
 const alive=()=>sheet.isConnected&&gen===bfGeneration&&owner===bcOwner&&!!bfToken;
 let existing=null,busy=true;
 const status=el('select');for(const [v,label] of [['open','Nog gepland'],['done','Uitgevoerd'],['adapted','Aangepast uitgevoerd'],['dismissed','Niet uitgevoerd']]){const opt=el('option',label);opt.value=v;status.append(opt)}
 const effect=el('select');for(const [v,label] of [['','Nog niet beoordeeld'],['positief','Positief ervaren'],['neutraal','Geen merkbaar verschil'],['negatief','Negatief ervaren'],['onzeker','Onzeker']]){const opt=el('option',label);opt.value=v;effect.append(opt)}
 const updateEffect=()=>{effect.disabled=busy||!['done','adapted'].includes(status.value);if(!['done','adapted'].includes(status.value))effect.value=''};status.addEventListener('change',updateEffect);
 const notes=area('',()=>{});notes.maxLength=350;notes.placeholder='Wat heb je gedaan en hoe ging het?';
 const message=el('p','Adviesstatus laden…','muted');message.setAttribute('role','status');
 const button=btn('Opslaan in coachgeheugen',async()=>{
  if(busy||!alive())return;
  const selected=status.value,adapted=selected==='adapted',state=adapted?'done':selected,outcome=(adapted?'Aangepast uitgevoerd: ':'')+(state==='done'&&effect.value?'[Effect: '+effect.value+'] ':'')+notes.value.trim();
  if(adapted&&!notes.value.trim()){message.textContent='Beschrijf kort wat je hebt aangepast.';return}
  if(!confirm('Deze opvolging opslaan in je privécoachgeheugen? De coach kan dit in toekomstige analyses gebruiken. Je trainingsschema verandert niet.'))return;
  busy=true;button.disabled=status.disabled=notes.disabled=effect.disabled=true;
  try{
   if(!await bcToken()||!alive())throw Error('Sessie verlopen.');
   const patch={state,outcome,updated_at:new Date().toISOString()};
   const result=await pcJSON(existing?url:base,{method:existing?'PATCH':'POST',headers:{Prefer:'return=representation'},body:JSON.stringify(existing?patch:{user_id:owner,id,kind:'action',content,...patch})});
   if(!alive())return;
   const saved=Array.isArray(result)&&result.find(x=>x.id===id&&x.state===state&&x.outcome===outcome);
   if(!saved)throw Error('Opslag niet bevestigd. Open dit advies opnieuw om de status te controleren.');
   existing=saved;message.textContent='Adviesopvolging opgeslagen. Geen AI-aanvraag uitgevoerd.';
  }catch(e){if(alive())message.textContent=String(e.message||'Opslaan mislukt.')}
  finally{busy=false;if(alive()){button.disabled=status.disabled=notes.disabled=false;updateEffect()}}
 },'primary full');
 button.disabled=status.disabled=notes.disabled=effect.disabled=true;
 sheet.append(el('p',action),rcLabel('Status',status),rcLabel('Ervaren effect',effect),el('small','Jouw ervaring, geen bewijs dat het advies de verandering veroorzaakte.'),rcLabel('Resultaat / terugkoppeling',notes),el('small','Alleen door jou bevestigde opvolging wordt opgeslagen. Geen betaalde analyse.'),button,message);
 const base=bfURL+'/rest/v1/benfitness_coach_memory';
 let id='',url='';
 try{
  id=await pfFollowupId(r.id,action);url=base+'?user_id=eq.'+encodeURIComponent(owner)+'&id=eq.'+encodeURIComponent(id);
  if(!await bcToken()||!alive())throw Error('Sessie verlopen.');
  const rows=await pcJSON(url+'&select=id,kind,content,state,outcome');
  if(!alive())return;
  if(!Array.isArray(rows))throw Error('Coachgeheugen niet geladen.');
  existing=rows.find(x=>x.id===id)||null;
  if(existing&&(existing.kind!=='action'||existing.content!==content))throw Error('Dit geheugenitem kan niet veilig worden gekoppeld.');
  if(existing){const adapted=existing.state==='done'&&String(existing.outcome||'').startsWith('Aangepast uitgevoerd: ');status.value=adapted?'adapted':existing.state;let raw=adapted?existing.outcome.slice('Aangepast uitgevoerd: '.length):existing.outcome||'';const m=raw.match(/^\[Effect: (positief|neutraal|negatief|onzeker)\] /);if(m){effect.value=m[1];raw=raw.slice(m[0].length)}notes.value=raw}
  busy=false;button.disabled=status.disabled=notes.disabled=false;updateEffect();message.textContent=existing?'Eerder opgeslagen opvolging geladen.':'Nog geen opvolging voor dit advies.';
 }catch(e){if(alive())message.textContent=String(e.message||'Laden mislukt.')}
}
const pfOriginalReportView=acReportView;
acReportView=function(r,compact=false){
 const root=pfOriginalReportView(r,compact);
 if(compact||!bfToken||!bcOwner||r.status!=='completed'||!r.id)return root;
 const box=root.querySelector('.ac-action-box'),actions=pfFollowupActions(r.report),items=box?.querySelectorAll('li');
 if(!box||!actions.length||!items?.length)return root;
 for(const [i,action] of actions.entries()){
  const li=Array.from(items).find(x=>x.textContent.trim()===action);
  if(li)li.append(btn('Opvolging registreren',()=>pfFollowupOpen(r,action),'pf-followup-button'));
 }
 return root;
};
const pfOriginalReset=bfResetLocal;
bfResetLocal=function(){if(pfFollowupDialog){if(pfFollowupDialog.sheet.isConnected)pfFollowupDialog.close();pfFollowupDialog=null}pfOriginalReset()};

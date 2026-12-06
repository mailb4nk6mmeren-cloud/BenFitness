/* Curated retrieval, no network/embedding/model calls. */
function retrieveCoachEvidence(library,data,kind){
 const norm=s=>String(s??'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/vo₂/g,'vo2');
 const words=s=>new Set(norm(s).match(/[\p{L}\p{N}]+/gu)||[]);
 const q=words(data.question),goal=words(JSON.stringify(data.current_goal||{})),plan=words(JSON.stringify(data.expert_context?.plan_context?.today||{}));
 const cardio=(data.cardio_context||[]).length>0, strength=!!(data.performance_evidence?.strength_windows||[]).some(x=>x.sets>0)||!!data.expert_context?.recent_strength_sessions?.length;
 const shoulder=(data.recovery_journal?.recent_complaints||[]).some(x=>/schouder|shoulder/i.test(x.region||''));
 const recentHrv=data.performance_evidence?.hrv_prior_28_n>0,weight=!!data.performance_evidence?.latest_weight_protein_reference;
 const checkins=!!data.recovery_journal?.latest_checkins?.length, sleep=!!(data.health_context?.sleep_hours?.latest||data.recent_7_days?.garmin?.sleep_hours?.n);
 const context={strength:strength?4:0,cardio:cardio?5:0,hybrid:cardio&&strength?4:0,complaint:shoulder?6:0,nutrition:weight?3:0,recovery:recentHrv||checkins?3:0,sleep:sleep?2:0,motivation:0};
 const match=(tags,set)=>tags.reduce((n,t)=>n+(set.has(norm(t))?1:0),0);
 const scored=library.rules.filter(x=>x.status==='active').map(rule=>{
  const qm=match(rule.tags,q),gm=match(rule.tags,goal),pm=match(rule.tags,plan);
  let base=context[rule.domain]||0;
  if(rule.id==='E05'&&!shoulder&&!q.has('schouder')&&!q.has('shoulder')&&!goal.has('schouder'))base=0;
  if(rule.id==='E14'&&!qm&&!gm)base=0;
  if(rule.id==='E10'&&!qm&&!gm&&!pm)base=Math.max(0,base-2);
  if(rule.id==='E13'&&recentHrv)base+=1;
  if(rule.id==='E04'&&cardio)base+=1;
  if(rule.id==='E11'&&weight&&data.current_goal?.target_weight_kg>data.performance_evidence?.latest_weight_protein_reference?.kg)base+=1;
  if(rule.id==='E05'&&!shoulder&&!qm&&!gm)return {rule,score:0};
  if(rule.id==='E14'&&!qm&&!gm)return {rule,score:0};
  return {rule,score:qm*20+gm*3+pm*2+(kind==='chat'?base*.5:base)};
 }).filter(x=>x.score>0).sort((a,b)=>b.score-a.score||a.rule.id.localeCompare(b.rule.id));
 // Broad reports prioritize distinct domains; chat prioritizes the actual question.
 if(kind==='chat'&&q.size){const explicit=scored.filter(x=>match(x.rule.tags,q)>0);if(explicit.length)return explicit.slice(0,4).map(x=>x.rule)}
 const chosen=[],domains=new Set();
 for(const x of scored){if(domains.has(x.rule.domain))continue;chosen.push(x.rule);domains.add(x.rule.domain);if(chosen.length===4)break}
 return chosen;
}
function evidenceCoreQuality(d){
 const ex=(d.expert_context?.recent_strength_sessions||[]).flatMap(s=>s.exercises||[]);
 return [ex.reduce((n,e)=>n+(e.sets?.length||0),0),ex.filter(e=>e.previous_comparable?.length).length,d.exercise_comparisons?.length||0,d.expert_context?.planned_exercise_history?.length||0,d.expert_context?.plan_context?.today?.exercises?.length||0,d.expert_context?.plan_context?.tomorrow?.exercises?.length||0,d.current_device_plan?.length||0,d.cardio_context?.length||0,(d.cardio_context||[]).filter(c=>c.latest?.zone_pct).length,d.performance_evidence?.matched_exercises?.length||0,d.performance_evidence?.weight_windows?.length||0,d.recovery_journal?.recent_complaints?.length||0,d.coach_memory?.length||0];
}
function fitCoachEvidence(data,instructions,kind,library,fit){
 const baseline=fit(data,instructions,kind);
 if(!baseline.ok)return {fit:baseline,instructions,selected:[]};
 const eligible=retrieveCoachEvidence(library,data,kind),quality=evidenceCoreQuality(baseline.data);
 const ruleText='\nGebruik alleen passende knowledge_rules als wetenschappelijke bron, niet als persoonlijk bewijs. Citeer bij de relevante zin [E01] enz. uitsluitend aangeboden IDs; geen eigen bronlijst, URLs of verzonnen bronnen.';
 for(let n=eligible.length;n>=1;n--){
  const selected=eligible.slice(0,n),context={...data,knowledge_rules:Object.fromEntries(selected.map(x=>[x.id,x.rule]))};
  const candidate=fit(context,instructions+ruleText,kind);
  if(candidate.ok&&evidenceCoreQuality(candidate.data).every((v,i)=>v>=quality[i]))return {fit:candidate,instructions:instructions+ruleText,selected};
 }
 return {fit:baseline,instructions,selected:[]};
}
function finalizeCoachEvidence(report,selected){
 const allowed=new Map(selected.map(s=>[s.id,s])),cited=new Set();let unknown=false;
 // A model-authored bibliography is never accepted as verified sources.
 let text=String(report).replace(/^##\s+(?:Wetenschappelijke bronnen|Bronnen|Referenties)\s*$/im,'\n## __BF_SOURCE_CUTOFF__').split('## __BF_SOURCE_CUTOFF__')[0].trim();
 text=text.replace(/\[E(\d{1,5})\]/gi,(_,n)=>{
  const id='E'+n;if(!allowed.has(id)){unknown=true;return '(bron niet geverifieerd)'}cited.add(id);return '['+id+']'
 });
 if(!selected.length&&!unknown)return text;
 const lines=[...cited].map(id=>{const x=allowed.get(id);return '- ['+id+'] '+x.source+' — '+x.url});
 if(!lines.length)lines.push('Geen gecontroleerde bronverwijzing in deze analyse.');
 if(unknown)lines.push('Een niet-aangeboden bron-ID is verwijderd; de bijbehorende uitspraak is niet inhoudelijk gevalideerd.');
 if(cited.size)lines.push('Bron-ID gecontroleerd; de wetenschappelijke juistheid van de AI-interpretatie is niet automatisch bewezen.');
 return text+'\n\n## Wetenschappelijke bronnen\n'+lines.join('\n');
}
export {retrieveCoachEvidence,evidenceCoreQuality,fitCoachEvidence,finalizeCoachEvidence};

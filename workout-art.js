/* Workout artwork is a display-only enhancement. No writes or requests beyond local images. */
function bfWorkoutArtKeys(type,name,activity='',completedSport=''){
 const words=v=>String(v||'').toLowerCase().replace(/[-_]+/g,' ');
 const unique=a=>[...new Set(a)];
 if(type==='rest')return [];
 if(type==='strength'){
  const n=words(name);
  if(/\bupper\b|bovenlichaam/.test(n))return ['upper'];
  if(/\blower\b|\blegs?\b|benen|onderlichaam/.test(n))return ['lower'];
  if(/\bpush\b|\bduwen\b/.test(n))return ['push'];
  if(/\bpull\b|\btrekken\b/.test(n))return ['pull'];
  return ['other'];
 }
 if(type==='cardio'){
  const sports=v=>String(v||'').split(/[/,;|&]|\b(?:of|or|en|and)\b/i).flatMap(part=>{
   const n=words(part),out=[];
   if(/swim|zwem/.test(n))out.push('swim');
   if(/mountain\s*bik|\bmtb\b/.test(n))out.push('mtb');
   if(/hardlop|\brun(?:ning)?\b|jog|treadmill|duurloop/.test(n))out.push('run');
   return out;
  });
  const actual=sports(completedSport),selected=sports(activity),planned=sports(name);
  const chosen=unique(actual.length?actual:selected.length?selected:planned);
  if(chosen.length===2&&chosen.includes('run')&&chosen.includes('mtb'))return ['run-mtb'];
  return chosen.length?chosen.slice(0,2):['other'];
 }
 return ['other'];
}
const bfArtBaseToday=p8Today;
p8Today=function(){
 bfArtBaseToday();
 const card=app.querySelector('.bf-workout-card'),thumb=card?.querySelector('.bf-workout-thumb');
 if(!thumb)return;
 const d=localDate(),i=(new Date(d+'T12:00:00').getDay()+6)%7,local=state.logs[d+'|'+i],p=local||state.plan[i];
 if(!p||p.type==='rest'||local?.completion?.status==='skipped')return;
 // Use the existing completion display, never import or mutate Garmin records.
 const actual=card.dataset.completion==='garmin'?card.querySelector('.bf-workout-copy h2')?.textContent:'';
 const confirmedLocal=local?.finished===true?local.activity:'';
 const keys=bfWorkoutArtKeys(p.type,p.name,confirmedLocal,actual);
 if(!keys.length)return;
 const original=[...thumb.childNodes];
 thumb.dataset.workoutArt=keys.join('+');thumb.replaceChildren();
 for(const key of keys){
  const img=document.createElement('img');img.alt='';img.decoding='async';
  img.onerror=()=>{if(!thumb.isConnected)return;delete thumb.dataset.workoutArt;thumb.replaceChildren(...original);if(!original.length)thumb.append(bfPremiumIcon('training'))};
  img.src='./workout-'+key+'.jpg';thumb.append(img);
 }
};

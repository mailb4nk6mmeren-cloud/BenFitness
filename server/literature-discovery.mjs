/* Literature discovery only: public fixed queries, no fitness data, no auto approval.
   Europe PMC API: https://europepmc.org/RestfulWebService */
const BASE='https://www.ebi.ac.uk/europepmc/webservices/rest/';
const TOPICS={
 strength:'("resistance training" OR hypertrophy OR "repetitions in reserve" OR deloading)',
 cardio:'(running OR swimming OR cycling OR "mountain biking") AND (endurance OR performance OR "training intensity")',
 hybrid:'("concurrent training" OR "combined strength and endurance")',
 recovery:'("heart rate variability" OR athlete sleep OR "training recovery")',
 nutrition:'(bodybuilding OR "resistance training") AND (protein OR creatine OR "energy surplus")',
 shoulder:'("rotator cuff" OR "shoulder pain") AND (exercise OR rehabilitation)',
 motivation:'(sport OR exercise) AND ("self determination" OR "autonomy support")'
};
function publicReviewQueries(now){
 const start=new Date(now.getTime()-90*86400000).toISOString().slice(0,10),end=now.toISOString().slice(0,10);
 return Object.entries(TOPICS).map(([domain,term])=>({domain,query:term+' AND SRC:MED AND FIRST_PDATE:['+start+' TO '+end+'] AND (PUB_TYPE:"systematic review" OR PUB_TYPE:"meta-analysis" OR PUB_TYPE:"practice guideline" OR PUB_TYPE:"randomized controlled trial")'}));
}
const safeText=x=>String(x??'').replace(/[<>\r\n\x00-\x1f]/g,' ').replace(/\s+/g,' ').trim().slice(0,300);
function reviewCandidate(x,domain){
 if(x?.source!=='MED'||!/^\d{1,12}$/.test(String(x.id)))return null;
 const pmcid=/^PMC\d+$/.test(x.pmcid||'')?x.pmcid:null;
 const flags=Array.isArray(x.commentCorrectionList?.commentCorrection)?x.commentCorrectionList.commentCorrection.map(y=>({type:safeText(y.type),id:/^\d+$/.test(String(y.id))?String(y.id):null})):null;
 return {pmid:String(x.id),title:safeText(x.title),year:safeText(x.pubYear),domain,source:'https://pubmed.ncbi.nlm.nih.gov/'+x.id+'/',pmcid,full_text:pmcid&&x.isOpenAccess==='Y'?'https://pmc.ncbi.nlm.nih.gov/articles/'+pmcid+'/':null,publication_type:safeText(x.pubType||x.pubTypeList?.pubType?.join(', ')),flags,status:'pending_review'};
}
function mergeReviewCandidates(groups,library){
 const known=new Set(library.rules.map(r=>r.url.match(/pubmed\.ncbi\.nlm\.nih\.gov\/(\d+)/)?.[1]).filter(Boolean));
 const knownPmc=new Set(library.rules.map(r=>r.url.match(/\/articles\/(PMC\d+)/)?.[1]).filter(Boolean));
 const result=new Map();
 for(const [domain,rows] of groups)for(const x of rows){const a=reviewCandidate(x,domain);if(!a||known.has(a.pmid)||knownPmc.has(a.pmcid)||result.has(a.pmid))continue;result.set(a.pmid,a)}
 return [...result.values()];
}
async function requestJson(path,params,fetcher=fetch){
 const url=new URL(path,BASE);url.search=new URLSearchParams(params);
 const res=await fetcher(url,{signal:AbortSignal.timeout(20000),redirect:'error',headers:{Accept:'application/json'}});
 if(!res.ok)throw Error('Europe PMC HTTP '+res.status);
 const value=await res.json();if(!Array.isArray(value?.resultList?.result))throw Error('Unexpected Europe PMC response');return value.resultList.result;
}
async function discoverLiterature(library,now=new Date(),fetcher=fetch,pause=ms=>new Promise(r=>setTimeout(r,ms))){
 const groups=[],failures=[];
 for(const q of publicReviewQueries(now)){
  try{groups.push([q.domain,await requestJson('search',{query:q.query,format:'json',resultType:'core',pageSize:'8',sort:'FIRST_PDATE desc'},fetcher)])}
  catch(e){failures.push({domain:q.domain,error:safeText(e.message)})}await pause(1000);
 }
 const corrections=[];
 for(const rule of library.rules){
  const pmid=rule.url.match(/pubmed\.ncbi\.nlm\.nih\.gov\/(\d+)/)?.[1],pmc=rule.url.match(/\/articles\/(PMC\d+)/)?.[1];
  if(!pmid&&!pmc){corrections.push({id:rule.id,status:'manual_check_required'});continue}
  try{
   const rows=await requestJson('search',{query:pmid?'EXT_ID:'+pmid+' AND SRC:MED':'PMCID:'+pmc,format:'json',resultType:'core',pageSize:'5'},fetcher);
   const item=rows.find(x=>pmid?String(x.id)===pmid&&x.source==='MED':x.pmcid===pmc&&x.source==='MED');
   if(!item){corrections.push({id:rule.id,status:'not_found'});continue}
   const x=reviewCandidate(item,rule.domain);
   const notices=(x.flags||[]).filter(y=>/errat|correct|retract|concern/i.test(y.type));
   const publication=x.publication_type;
   corrections.push({id:rule.id,status:notices.length||/retract|erratum/i.test(publication)?'review_required':'no_notice_in_returned_metadata',notices});
  }catch(e){corrections.push({id:rule.id,status:'lookup_failed',error:safeText(e.message)})}finally{await pause(1000)}
 }
 return {checked_at:now.toISOString(),library_version:library.version,scope:'Discovery only. Not exhaustive. Metadata absence is not proof of no correction. All findings require review. No automatic knowledge changes.',candidates:mergeReviewCandidates(groups,library),corrections,failures};
}
async function fetchOpenFullText(pmcid,fetcher=fetch){
 if(!/^PMC\d{1,12}$/.test(pmcid))throw Error('Invalid PMC identifier');
 const rows=await requestJson('search',{query:'PMCID:'+pmcid,format:'json',resultType:'core',pageSize:'5'},fetcher);
 const item=rows.find(x=>x.pmcid===pmcid&&x.isOpenAccess==='Y');
 if(!item)throw Error('Open access not confirmed');
 const res=await fetcher(new URL(pmcid+'/fullTextXML',BASE),{signal:AbortSignal.timeout(30000),redirect:'error',headers:{Accept:'application/xml'}});
 if(!res.ok)throw Error('Full text HTTP '+res.status);
 const len=Number(res.headers.get('content-length'));if(len>5_000_000)throw Error('Full text too large');
 // Bound the download, return for local reading only; never inject raw XML into coach context.
 const reader=res.body.getReader(),parts=[];let total=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>5_000_000)throw Error('Full text too large');parts.push(value)}}finally{await reader.cancel().catch(()=>{})}
 const all=new Uint8Array(total);let offset=0;for(const p of parts){all.set(p,offset);offset+=p.length}
 const xml=new TextDecoder().decode(all);if(!/<article(?:\s|>)/.test(xml)||!/<body(?:\s|>)/.test(xml))throw Error('Full text unavailable or unexpected XML');
 return {pmcid,xml};
}
export {publicReviewQueries,reviewCandidate,mergeReviewCandidates,discoverLiterature,fetchOpenFullText};

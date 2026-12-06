import {readFileSync,writeFileSync,appendFileSync} from 'node:fs';
import {discoverLiterature,fetchOpenFullText} from '../server/literature-discovery.mjs';
const lib=JSON.parse(readFileSync(new URL('../server/coach-evidence-rules.json',import.meta.url),'utf8'));
const args=process.argv.slice(2);
if(args[0]==='--full-text'){
 if(args.length!==2)throw Error('Usage: node scripts/literature-review.mjs --full-text PMC123456');
 const result=await fetchOpenFullText(args[1]);
 // Deliberately write only to stdout for explicit local human review. No automatic ingestion.
 process.stdout.write(result.xml);
}else{
 if(args.length)throw Error('Unexpected argument');
 const result=await discoverLiterature(lib);
 const esc=s=>String(s??'').replace(/[^\p{L}\p{N}\s.,:;()\-–]/gu,' ').replace(/\s+/g,' ').slice(0,320);
 const lines=['# BenFitness literature review queue','',result.scope,'','Checked '+result.checked_at,'','## Candidate publications',''];
 for(const x of result.candidates)lines.push('- '+esc(x.domain)+' — ['+esc(x.title||x.pmid)+']('+x.source+')'+(x.full_text?' · [Open full text]('+x.full_text+')':'')+' · **Pending review**');
 if(!result.candidates.length)lines.push('No new candidates returned by these bounded searches.');
 lines.push('','## Corrections and withdrawals','');
 for(const x of result.corrections)lines.push('- '+esc(x.id)+' — '+esc(x.status)+(x.notices?.length?' ('+x.notices.map(y=>esc(y.type)).join(', ')+')':''));
 lines.push('','## Search failures','');
 for(const x of result.failures)lines.push('- '+esc(x.domain)+': '+esc(x.error));
 if(!result.failures.length)lines.push('No topic-search failures reported.');
 if(process.env.GITHUB_STEP_SUMMARY)appendFileSync(process.env.GITHUB_STEP_SUMMARY,lines.join('\n')+'\n');
 else console.log(lines.join('\n'));
 // Do not mistake a partial API outage for a successful scan.
 if(result.failures.length||result.corrections.some(x=>x.status==='lookup_failed'||x.status==='not_found'))process.exitCode=1;
}

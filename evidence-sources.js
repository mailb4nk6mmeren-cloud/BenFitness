/* Only exact curated ID, title and URL matches become clickable. Never parse arbitrary HTML. */
const bfScientificSources=Object.freeze({"E01":{"title":"ACSM 2026 · krachttraining","url":"https://pubmed.ncbi.nlm.nih.gov/41843416/"},"E02":{"title":"Schumann et al. 2022 · concurrent training","url":"https://pubmed.ncbi.nlm.nih.gov/34757594/"},"E04":{"title":"Garmin · Training Effect","url":"https://www8.garmin.com/manuals/webhelp/forerunner245/EN-US/GUID-7275629E-743A-4658-A284-C84F42A66AE5.html"},"E05":{"title":"JOSPT 2025 · schouderklachten","url":"https://pubmed.ncbi.nlm.nih.gov/40165544/"},"E06":{"title":"Iraki et al. 2019 · bodybuildingvoeding","url":"https://pubmed.ncbi.nlm.nih.gov/31247944/"},"E07":{"title":"Saw et al. 2016 · herstelmonitoring","url":"https://pubmed.ncbi.nlm.nih.gov/26423706/"},"E08":{"title":"Walsh et al. 2021 · slaap bij sporters","url":"https://bjsm.bmj.com/content/55/7/356"},"E09":{"title":"Liu et al. · motivatie en coachrelatie","url":"https://doi.org/10.1177/17479541251400621"},"E10":{"title":"Robinson et al. 2024 · nabijheid spierfalen","url":"https://pubmed.ncbi.nlm.nih.gov/38970765/"},"E11":{"title":"Helms et al. 2023 · energieoverschot","url":"https://pubmed.ncbi.nlm.nih.gov/37914977/"},"E12":{"title":"Training intensity distribution · 2025","url":"https://pubmed.ncbi.nlm.nih.gov/39888556/"},"E13":{"title":"HRV-gestuurde duurtraining · 2021","url":"https://pubmed.ncbi.nlm.nih.gov/34489178/"},"E14":{"title":"Creatine en lichaamssamenstelling · 2024","url":"https://pubmed.ncbi.nlm.nih.gov/39074168/"},"E15":{"title":"Deloading Practices in Strength and Physique Sports · 2024","url":"https://pmc.ncbi.nlm.nih.gov/articles/PMC10948666/"},"E16":{"title":"Comparative effectiveness of physical training modalities on swimming performance · 2025","url":"https://pmc.ncbi.nlm.nih.gov/articles/PMC12423047/"}});
function bfEvidenceSourceList(body){
 const root=el('div',undefined,'ac-copy bf-evidence-sources');
 for(const line of String(body||'').split(/\r?\n/).filter(x=>x.trim())){
  const match=line.match(/^- \[(E\d+)\] (.+) — (https:\/\/\S+)$/);
  const known=match&&bfScientificSources[match[1]];
  if(known&&known.title===match[2]&&known.url===match[3]){
   const p=el('p'),a=el('a','['+match[1]+'] '+known.title);
   a.href=known.url;a.target='_blank';a.rel='noopener noreferrer';p.append(a);root.append(p);
  }else root.append(el('p',line));
 }
 return root;
}
function bfEvidenceChatBody(text){
 const parts=String(text||'').split(/\n## Wetenschappelijke bronnen\s*\n/);
 const root=el('div');root.append(el('p',parts[0]));
 if(parts.length===2){root.append(el('strong','Wetenschappelijke bronnen'),bfEvidenceSourceList(parts[1]))}
 else if(parts.length>2)root.append(el('p',parts.slice(1).join('\n')));
 return root;
}

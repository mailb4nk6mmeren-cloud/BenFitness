/* Apply only after independently verifying the active v20 deployment checksum.
 * No environment variables, secrets, or production source bundled here. */
export function replaceReviewedGarminManager(liveSource,baselineModule,candidateModule){
 const extract=m=>{const start=m.indexOf('function createGarminTokenManager('),end=m.lastIndexOf('export {createGarminTokenManager};');if(start<0||end<=start)throw Error('Missing reviewed module boundaries');return m.slice(start,end).trim()};
 const before=extract(baselineModule),after=extract(candidateModule);
 if(liveSource.split(before).length!==2||before===after)throw Error('Live token manager does not match reviewed baseline, or patch is empty');
 return liveSource.replace(before,after);
}

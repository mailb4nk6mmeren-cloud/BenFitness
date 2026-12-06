/* Compress repeated comparison field names, without dropping values.
   Arrays preserve nulls and exact field order; unknown schemas stay unchanged. */
function compactPerformanceComparisons(data){
 if(!Array.isArray(data.exercise_comparisons)||!data.exercise_comparisons.length)return false;
 const old=data.exercise_comparisons;
 const values=old.flatMap(x=>[x.current,x.prior]).filter(x=>x!==null&&x!==undefined);
 if(!values.length||values.some(x=>typeof x!=='object'||Array.isArray(x)))return false;
 const fields=Object.keys(values[0]);
 if(!fields.length||values.some(x=>Object.keys(x).length!==fields.length||fields.some(k=>!Object.prototype.hasOwnProperty.call(x,k))))return false;
 const next=old.map(x=>({...x,current:x.current==null?x.current:fields.map(k=>x.current[k]),prior:x.prior==null?x.prior:fields.map(k=>x.prior[k])}));
 if(JSON.stringify(next).length+JSON.stringify(fields).length+50>=JSON.stringify(old).length)return false;
 data.exercise_comparisons=next;
 data.exercise_comparison_tuple_order=fields;
 return true;
}
export {compactPerformanceComparisons};

/* Performance intent routes the existing evidence; never a medical clearance. */
const arr=x=>Array.isArray(x)?x:[];
export function performanceIntent(t,plan,date,kind){
 if(!["day","morning"].includes(kind))return kind==="chat"?"answer_question":"period_review";
 const s=t?.schedule_advice?.action,h=t?.hybrid_advice?.action;
 if(s==="respect_skip")return "respect_skip";
 if(s==="already_trained")return "review_completed";
 if(s==="recover_today")return "recover_overlap";
 if(["verify_overlap","unknown_strength_focus"].includes(s))return "verify_load";
 const workouts=arr(t?.today_workouts);
 if(workouts.some(w=>w[9]==="cloud_device_conflict"))return "verify_load";
 const completed=workouts.some(w=>w[3]==="completed"||w[3]==="partial"||w[3]==="in_progress"&&Number(w[5])>0);
 const garmin=arr(t?.today_garmin).length>0;
 if(completed||garmin)return "review_observed";
 if(s==="respect_rest")return "planned_rest";
 if(["consider_separation","verify_intensity"].includes(h)||s==="consider_overlap")return "adapt_overlap";
 const index=typeof date==="string"?(new Date(date+"T12:00:00Z").getUTCDay()+6)%7:NaN;
 const p=Array.isArray(plan)&&plan.length===7?plan[index]:null;
 if(p?.type==="rest")return "planned_rest";
 if(["strength","cardio"].includes(p?.type))return "evaluate_planned";
 return "goal_based";
}
const directives={
 respect_skip:"Respecteer bewuste skip; reden en volgende passende stap, niet inhalen.",
 review_completed:"Geplande belasting al uitgevoerd: beoordeel prikkel, prestatie en volgende passende sessie; geen herhaling.",
 recover_overlap:"Belaste spiergroepen niet opnieuw trainen; geef passende rust of niet-overlappende optie en vervolgstap.",
 verify_load:"Verifieer onzekere of conflicterende belasting; geen speculatieve progressie.",
 review_observed:"Beoordeel vandaag geregistreerde activiteit en relevante progressie; Garmin-only kracht zonder sets is onbekende spierbelasting. Geen extra training puur om kalender af te vinken.",
 planned_rest:"Respecteer geplande rust; gebruik die voor vooruitplanning, voeding of evaluatie. Geen verplicht extra sportmoment.",
 adapt_overlap:"Weeg lokale vermoeidheid en prioriteit; kies aangepaste dosis of spreiding, niet automatisch rust.",
 evaluate_planned:"Beoordeel normale geplande training als eerste optie wanneer actuele klachten en belastbaarheid dat toelaten; één lage of ontbrekende biomarker is geen zelfstandig rustargument. Bij relevante twijfel geef een zelfcheck met passend alternatief.",
 goal_based:"Geen bevestigd schema: geef doelgerichte conditionele trainingsopties, geen verzonnen planning.",
 period_review:"Benoem belangrijkste knelpunt, prioriteiten en meetbare volgende stap.",
 answer_question:"Beantwoord de vraag direct; alleen relevante context en concreet advies."
};
export function performanceIntentInstruction(t,plan,date,kind){
 return "\nCoachprioriteit: "+directives[performanceIntent(t,plan,date,kind)]+" Actuele symptomen en veiligheidsgrenzen blijven leidend.";
}

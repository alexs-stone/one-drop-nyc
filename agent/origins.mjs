// Different host names deliberately separate the investigator's loopback cookie from all four peers.
export const reader='http://127.0.0.1:49731';
export const sites=Object.freeze({street:'http://localhost:49732',bay:'http://localhost:49733',rain:'http://localhost:49734',drain:'http://localhost:49735'});
export const origins={lab:reader,...sites};

export async function environment(production=false) {
 if (!production) return {origins,sites,reader};
 const {default: published}=await import('../deploy/prod-origins.json',{with:{type:'json'}});
 const all=Object.values(published);
 if (all.length!==5||new Set(all).size!==5||!Object.keys(origins).every(k=>/^https:\/\/onedrop-[a-z-]+\.pages\.dev$/.test(published[k]))) throw Error('Expected five independent One Drop HTTPS origins');
 const {lab,...peers}=published;
 return {origins:published,reader:lab,sites:peers};
}

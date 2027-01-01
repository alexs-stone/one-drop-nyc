import {createReader} from './client.mjs';
const kit=createReader();
const evidence=await kit.get_flood_evidence();
console.log('Street source',evidence.records.street.by);
console.log('Observed pairs',(await kit.compare_peak_times()).pairs);
console.log('Missing sample',await kit.test_sample_sensitivity({station:'street',time:'10:28:44'}));
console.log('Model only',await kit.compare_drainage_scenario({cell:82,time:'10:54',drain:30}));

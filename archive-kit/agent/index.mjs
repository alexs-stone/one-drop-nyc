import {handle} from './handler.mjs';
// Intentionally different from the official station. Never import as observations.
const series={
 '2023-09-29':[{at:'08:15:00',cm:20},{at:'08:35:00',cm:39.5}],
 '2024-09-20':[{at:'10:18:00',cm:17},{at:'10:46:30',cm:54.1}]
};
// Fictional station and data, independent of the Queens comparison.
const station={sensor:'GBLIV-7',date:'2025-07-01',rows:[{at:'06:30:00',cm:5.7},{at:'08:40:00',cm:18.2}]};
export default {fetch:request=>handle(request,series,{station})};

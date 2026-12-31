// Depths at ONE cell and ONE minute. Keep the previous weather separate
// from the fixed storm when the visitor starts on a dry street.
export function cellDepth(prior,reference,scenario){
 const values=[prior,reference,scenario];
 if(!values.every(n=>Number.isFinite(n)&&n>=0))throw new RangeError('Expected non-negative model depths in cm');
 const [beforeCm,referenceCm,afterCm]=values.map(n=>Number(n.toFixed(1))||0);
 return {beforeCm,referenceCm,afterCm,deltaFromReferenceCm:Number((afterCm-referenceCm).toFixed(1))||0};
}

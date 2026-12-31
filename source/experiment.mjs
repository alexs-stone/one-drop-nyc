// Local scenario experiment

/**
 * Resolve experiment arguments without mutating any of the supplied objects.
 * A zero-rain current scenario can inherit reference rain and tide when a
 * nonzero integer shift is requested and rain was not explicitly supplied.
 */
export function normalizeExperiment(args, current, reference) {
  const normalized = { ...args };
  const shiftRequested = Number.isInteger(args.shift) && args.shift !== 0;
  const explicitRain = Object.hasOwn(args, 'rain');

  if (shiftRequested && current.rain === 0 && explicitRain && args.rain === 0) {
    return { args: normalized, note: 'The shift has no effect because rain was explicitly set to 0.' };
  }

  if (shiftRequested && current.rain === 0 && !explicitRain && args.reference !== true) {
    normalized.rain = reference.rain;
    if (!Object.hasOwn(args, 'tide')) normalized.tide = reference.tide;
    const assumptions = ['rain'];
    if (!Object.hasOwn(args, 'tide')) assumptions.push('tide');
    return { args: normalized, note: `Loaded ${assumptions.join(' and ')} assumptions from the reference scenario.` };
  }

  return { args: normalized, note: '' };
}

/** Find the nearest inlet using Euclidean distance, rounded to one decimal. */
export function nearestInlet(x, y, inlets) {
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Array.isArray(inlets)) return null;

  let nearest = null;
  let nearestDistance = Infinity;
  for (const inlet of inlets) {
    if (!inlet || !Number.isFinite(inlet.x) || !Number.isFinite(inlet.y)) continue;
    const distance = Math.hypot(inlet.x - x, inlet.y - y);
    if (distance < nearestDistance) {
      nearestDistance = distance;
      nearest = { id: inlet.id, x: inlet.x, y: inlet.y, metres: Math.round(distance * 10) / 10 };
    }
  }
  return nearest;
}

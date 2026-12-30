export const HOURLY_LIMIT = 40;
export const DAILY_LIMIT = 200;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

// Optional, bounded review profile. Existing counters survive config changes.
export function reserve(storage, nowMs, clientHash, profile = {}) {
  const limit=(v,base,max)=>Number.isSafeInteger(v)&&v>=1&&v<=max?v:base;
  const daily=limit(profile.daily, DAILY_LIMIT, 2000);
  const hourly=limit(profile.hourly, HOURLY_LIMIT, 200);
  return storage.transactionSync(() => {
    const day = Math.floor(nowMs / DAY);
    const state = storage.kv.get('budget');
    const count = state?.day === day ? state.count : 0;
    // Keep the previous day's events if they still count toward a rolling limit.
    const recent = (state?.recent ?? []).filter(([time]) => time > nowMs - HOUR);
    const hour = recent
      .filter(([, hash]) => hash === clientHash)
      .map(([time]) => time)
      .sort((a, b) => a - b);

    const retryAt = Math.max(
      nowMs,
      count >= daily ? (day + 1) * DAY : nowMs,
      hour.length >= hourly ? hour[hour.length - hourly] + HOUR : nowMs,
    );
    if (retryAt > nowMs) {
      return { allowed: false, retryAfter: Math.ceil((retryAt - nowMs) / 1000) };
    }

    recent.push([nowMs, clientHash]);
    storage.kv.put('budget', { day, count: count + 1, recent });
    return { allowed: true, retryAfter: 0 };
  });
}

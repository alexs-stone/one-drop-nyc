import { DurableObject } from 'cloudflare:workers';
import { reserve } from './budget.mjs';
import { gateway } from './request.mjs';

export class GuestBudget extends DurableObject {
  take(ipHash) {
    const now = Date.now();
    const result = reserve(this.ctx.storage, now, ipHash, {daily:Number(this.env.DAILY_LIMIT),hourly:Number(this.env.HOURLY_LIMIT)});
    if (result.allowed) this.ctx.storage.setAlarm(now + 3601000);
    return result;
  }
  alarm() {
    const kv = this.ctx.storage.kv;
    const state = kv.get('budget');
    if (state) kv.put('budget', { ...state, recent: state.recent.filter(([time]) => time > Date.now() - 3600000) });
  }
}

export default {
  fetch(req, env) {
    return gateway(req, env.GEMINI_API_KEY,
      hash => env.BUDGET.getByName('all-five-sites-v1').take(hash), fetch, env.GUEST_QUOTA);
  }
};

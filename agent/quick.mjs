// Local strict parser. Return {ok:true,args} OR {ok:false,reason}. No side effects.
const views = {
  block:'block', life: 'life', 生活: 'life',
  district: 'district', 全景: 'district',
  street: 'street', 街道: 'street',
  stack: 'stack', 四层: 'stack',
  slice: 'slice', cutaway: 'slice', 剖面: 'slice',
};

const numbers = {
  shift: ['shift', -60, 60],
  rain: ['rain', 0, 120], 雨强: ['rain', 0, 120],
  drain: ['drain', 0, 150], 排水: ['drain', 0, 150],
  tide: ['tide', -80, 80], 潮位: ['tide', -80, 80],
  soak: ['soak', 0, 90], 吸收: ['soak', 0, 90],
};

export function parseQuick(text) {
  if (typeof text !== 'string' || !text.trim()) {
    return { ok: false, reason: 'empty' };
  }

  const args = {};
  let rest = text.trim().toLowerCase();
  while (rest) {
    let key;
    let value;
    let match;
    let bounds;
    if ((match = /^(\d{2}:[0-5]\d)(?=\s|$)/.exec(rest))) {
      key = 'time';
      value = match[1];
      if (value < '08:30' || value > '13:30') {
        return { ok: false, reason: 'range' };
      }
    } else if ((match = /^(life|生活|district|全景|street|街道|stack|四层|slice|cutaway|剖面)(?=\s|$)/.exec(rest))) {
      key = 'view';
      value = views[match[1]];
    } else if ((match = /^(8[456])(?:th|街)(?=\s|$)|^(channel|海峡路)(?=\s|$)/.exec(rest))) {
      key = 'site';
      value = match[1] ? match[1] + 'th' : 'channel';
    } else if ((match = /^雨峰\s*(提前|推迟)\s*(\d+)(?:\s*分钟)?(?=\s|$)/.exec(rest))) {
      [key, ...bounds] = numbers.shift;
      value = Number(match[2]) * (match[1] === '提前' ? -1 : 1);
    } else if ((match = /^(?:(shift|rain|drain|tide|soak)\s+|(雨强|排水|潮位|吸收)\s*)([+-]?\d+)(?:\s*(分钟|%|％))?(?=\s|$)/.exec(rest))) {
      [key, ...bounds] = numbers[match[1] || match[2]];
      const unit = match[4];
      if (unit && (unit === '分钟' ? key !== 'shift' : !['drain', 'soak'].includes(key))) {
        return { ok: false, reason: 'unit' };
      }
      value = Number(match[3]);
    } else {
      return { ok: false, reason: 'unknown' };
    }

    if (bounds) {
      const [min, max] = bounds;
      if (value < min || value > max || value % 5 !== 0) {
        return { ok: false, reason: 'range' };
      }
      value = value || 0;
    }
    if (Object.hasOwn(args, key) && args[key] !== value) {
      return { ok: false, reason: 'conflict' };
    }
    args[key] = value;
    rest = rest.slice(match[0].length).trimStart();
  }
  return { ok: true, args };
}

export const TIMEZONE = 'Asia/Shanghai';
export const BOUNDARY_RULE = 'left_closed_right_open';

export const ALLOWED_INTERVALS = [
  { value: 10, label: '10分钟', short: '10m', color: '#3370FF' },
  { value: 15, label: '15分钟', short: '15m', color: '#00B42A' },
  { value: 20, label: '20分钟', short: '20m', color: '#14C9C9' },
  { value: 30, label: '30分钟', short: '30m', color: '#FF7D00' },
  { value: 60, label: '1小时', short: '1h', color: '#722ED1' },
  { value: 120, label: '2小时', short: '2h', color: '#EB2F96' },
];

export const ALLOWED_INTERVAL_VALUES = ALLOWED_INTERVALS.map((i) => i.value);

export function getIntervalMeta(minutes) {
  return (
    ALLOWED_INTERVALS.find((item) => item.value === Number(minutes)) || {
      value: Number(minutes),
      label: `${minutes}分钟`,
      short: `${minutes}m`,
      color: '#646A73',
    }
  );
}

/**
 * 解析 HH:MM 为从 00:00 起的分钟数（支持 00:00 ~ 24:00）
 * 非法返回 null
 */
export function parseTimeToMinutes(timeStr) {
  if (typeof timeStr !== 'string') return null;
  const trimmed = timeStr.trim();
  const match = /^([0-2]\d):([0-5]\d)$/.exec(trimmed);
  if (!match) return null;
  const hh = Number(match[1]);
  const mm = Number(match[2]);
  if (hh === 24 && mm === 0) return 1440;
  if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) {
    return hh * 60 + mm;
  }
  return null;
}

/**
 * 强校验时段列表：
 * 1. 至少 1 个时段
 * 2. 格式为 HH:MM（00:00 ~ 24:00）
 * 3. 严禁跨天 / 零长度：start_time < end_time
 * 4. 频率必须在 [10, 15, 20, 30, 60, 120] 中
 * 5. 左闭右开 [start, end) 语义下严禁任何重叠（允许 07:00-10:00 紧接 10:00-12:00）
 */
export function validateTimeSlots(slots) {
  const errors = [];
  const slotErrors = {};
  const overlapSegments = [];

  if (!Array.isArray(slots) || slots.length === 0) {
    return {
      valid: false,
      errors: ['请至少添加一个执行时段'],
      slotErrors,
      overlapSegments,
      normalized: [],
    };
  }

  const parsed = [];

  slots.forEach((slot, idx) => {
    const key = slot.id || String(idx);
    const startMin = parseTimeToMinutes(slot.start_time);
    const endMin = parseTimeToMinutes(slot.end_time);
    const interval = Number(slot.interval_minutes);

    if (startMin === null) {
      const msg = `第 ${idx + 1} 个时段开始时间格式无效（需 HH:MM，范围 00:00-23:59）`;
      errors.push(msg);
      slotErrors[key] = msg;
      return;
    }
    if (startMin === 1440) {
      const msg = `第 ${idx + 1} 个时段开始时间不能为 24:00`;
      errors.push(msg);
      slotErrors[key] = msg;
      return;
    }
    if (endMin === null) {
      const msg = `第 ${idx + 1} 个时段结束时间格式无效（需 HH:MM，范围 00:01-24:00）`;
      errors.push(msg);
      slotErrors[key] = msg;
      return;
    }
    if (startMin >= endMin) {
      const msg = `第 ${idx + 1} 个时段（${slot.start_time}-${slot.end_time}）非法：禁止跨天或零长度时段，结束时间必须晚于开始时间`;
      errors.push(msg);
      slotErrors[key] = msg;
      return;
    }
    if (!ALLOWED_INTERVAL_VALUES.includes(interval)) {
      const msg = `第 ${idx + 1} 个时段频率不在允许范围（10/15/20/30/60/120 分钟）`;
      errors.push(msg);
      slotErrors[key] = msg;
      return;
    }

    parsed.push({
      key,
      idx,
      start_time: slot.start_time.trim(),
      end_time: slot.end_time.trim(),
      startMin,
      endMin,
      interval_minutes: interval,
    });
  });

  // 按开始时间排序检查重叠（左闭右开：prev.endMin > curr.startMin 即视为重叠）
  const sorted = [...parsed].sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin);
  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1];
    const curr = sorted[i];
    if (prev.endMin > curr.startMin) {
      const overlapStart = curr.startMin;
      const overlapEnd = Math.min(prev.endMin, curr.endMin);
      overlapSegments.push({ startMin: overlapStart, endMin: overlapEnd });
      const msg = `时段重叠：${prev.start_time}-${prev.end_time} 与 ${curr.start_time}-${curr.end_time} 存在交叉（仅允许首尾相接）`;
      errors.push(msg);
      slotErrors[prev.key] = msg;
      slotErrors[curr.key] = msg;
    }
  }

  const normalized = sorted.map((s) => ({
    start_time: s.start_time,
    end_time: s.end_time,
    interval_minutes: s.interval_minutes,
  }));

  return {
    valid: errors.length === 0,
    errors,
    slotErrors,
    overlapSegments,
    normalized,
  };
}

export function formatTimeSlotsSummary(slots) {
  if (!Array.isArray(slots) || slots.length === 0) return '';
  const sorted = [...slots].sort(
    (a, b) => (parseTimeToMinutes(a.start_time) ?? 0) - (parseTimeToMinutes(b.start_time) ?? 0)
  );
  return sorted
    .map((s) => {
      const meta = getIntervalMeta(s.interval_minutes);
      return `${s.start_time}-${s.end_time}(${meta.short})`;
    })
    .join(' | ');
}

export function safeParseSlotsJson(jsonStr) {
  if (!jsonStr || typeof jsonStr !== 'string') return [];
  try {
    const data = JSON.parse(jsonStr);
    if (!Array.isArray(data)) return [];
    return data
      .filter((s) => s && typeof s.start_time === 'string' && typeof s.end_time === 'string')
      .map((s, idx) => ({
        id: `slot_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
        start_time: s.start_time,
        end_time: s.end_time,
        interval_minutes: Number(s.interval_minutes) || 10,
      }));
  } catch {
    return [];
  }
}

export function formatBeijingNow() {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(now);
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day} ${map.hour}:${map.minute}:${map.second}`;
}

export function buildExportPayload(tasks) {
  return {
    schema_version: '1.0.0',
    timezone: TIMEZONE,
    boundary_rule: BOUNDARY_RULE,
    exported_at: formatBeijingNow(),
    tasks: tasks.map((t) => ({
      record_id: t.id,
      enabled: Boolean(t.enabled),
      hierarchy: {
        product: t.product,
        site: t.site,
        ad_group: t.ad_group,
        item: t.item,
      },
      time_slots: (t.time_slots || []).map((s) => ({
        start_time: s.start_time,
        end_time: s.end_time,
        interval_minutes: Number(s.interval_minutes),
      })),
      updated_at: t.updated_at || '',
    })),
  };
}

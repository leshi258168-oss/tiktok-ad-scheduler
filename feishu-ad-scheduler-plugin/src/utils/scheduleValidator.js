export const TIMEZONE = 'Asia/Shanghai';
export const BOUNDARY_RULE = 'left_closed_right_open';

export const ALLOWED_INTERVALS = [
  { value: 10, label: '10分钟', short: '10m', color: '#2F6BFF' },
  { value: 15, label: '15分钟', short: '15m', color: '#10B981' },
  { value: 20, label: '20分钟', short: '20m', color: '#06B6D4' },
  { value: 30, label: '30分钟', short: '30m', color: '#F59E0B' },
  { value: 60, label: '1小时', short: '1h', color: '#8B5CF6' },
  { value: 120, label: '2小时', short: '2h', color: '#EC4899' },
];

export const ALLOWED_INTERVAL_VALUES = ALLOWED_INTERVALS.map((i) => i.value);

export function getIntervalMeta(minutes) {
  return (
    ALLOWED_INTERVALS.find((item) => item.value === Number(minutes)) || {
      value: Number(minutes),
      label: `${minutes}分钟`,
      short: `${minutes}m`,
      color: '#64748B',
    }
  );
}

export function uid(prefix = 'id') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function getTodayBeijingDate() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}`;
}

export function addDays(dateStr, days) {
  if (!isValidDateStr(dateStr)) return getTodayBeijingDate();
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function isValidDateStr(dateStr) {
  if (typeof dateStr !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return false;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/**
 * 解析 HH:MM 为从 00:00 起的分钟数（支持 00:00 ~ 24:00）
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
 * 强校验单个时段列表（北京时间、禁止跨天、禁止重叠、左闭右开）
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
      const msg = `时段 ${idx + 1} 开始时间无效`;
      errors.push(msg);
      slotErrors[key] = msg;
      return;
    }
    if (startMin === 1440) {
      const msg = `时段 ${idx + 1} 开始时间不能为 24:00`;
      errors.push(msg);
      slotErrors[key] = msg;
      return;
    }
    if (endMin === null) {
      const msg = `时段 ${idx + 1} 结束时间无效`;
      errors.push(msg);
      slotErrors[key] = msg;
      return;
    }
    if (startMin >= endMin) {
      const msg = `时段 ${idx + 1}（${slot.start_time}-${slot.end_time}）非法：禁止跨天或零长度，结束时间必须晚于开始时间`;
      errors.push(msg);
      slotErrors[key] = msg;
      return;
    }
    if (!ALLOWED_INTERVAL_VALUES.includes(interval)) {
      const msg = `时段 ${idx + 1} 执行频率不在允许范围`;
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

  const sorted = [...parsed].sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin);
  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1];
    const curr = sorted[i];
    if (prev.endMin > curr.startMin) {
      overlapSegments.push({
        startMin: curr.startMin,
        endMin: Math.min(prev.endMin, curr.endMin),
      });
      const msg = `时段重叠：${prev.start_time}-${prev.end_time} 与 ${curr.start_time}-${curr.end_time} 存在交叉（仅允许首尾相接）`;
      errors.push(msg);
      slotErrors[prev.key] = msg;
      slotErrors[curr.key] = msg;
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    slotErrors,
    overlapSegments,
    normalized: sorted.map((s) => ({
      start_time: s.start_time,
      end_time: s.end_time,
      interval_minutes: s.interval_minutes,
    })),
  };
}

/**
 * 强校验完整执行计划（支持 daily 每天 / date_ranges 多段独立日期范围）
 * - date_ranges 下：每段必须 start_date <= end_date
 * - 多段日期之间严格不交叉（闭区间校验：prev.end_date < curr.start_date）
 * - 每个日期段内部的时段独立执行强校验
 */
export function validateScheduleConfig(schedule) {
  if (!schedule || (schedule.schedule_type !== 'daily' && schedule.schedule_type !== 'date_ranges')) {
    return {
      valid: false,
      errors: ['无效的执行日类型'],
      dailyValidation: null,
      rangeValidations: {},
      rangeErrors: {},
      normalized: null,
    };
  }

  if (schedule.schedule_type === 'daily') {
    const dailyVal = validateTimeSlots(schedule.time_slots || []);
    return {
      valid: dailyVal.valid,
      errors: dailyVal.errors,
      dailyValidation: dailyVal,
      rangeValidations: {},
      rangeErrors: {},
      normalized: {
        schedule_type: 'daily',
        time_slots: dailyVal.normalized,
      },
    };
  }

  // date_ranges 模式
  const ranges = schedule.date_ranges || [];
  const errors = [];
  const rangeErrors = {};
  const rangeValidations = {};

  if (ranges.length === 0) {
    return {
      valid: false,
      errors: ['请至少添加一个执行日期段'],
      dailyValidation: null,
      rangeValidations,
      rangeErrors,
      normalized: null,
    };
  }

  const parsedRanges = [];

  ranges.forEach((r, idx) => {
    const key = r.id || String(idx);
    const start = (r.start_date || '').trim();
    const end = (r.end_date || '').trim();
    const slotVal = validateTimeSlots(r.time_slots || []);
    rangeValidations[key] = slotVal;

    if (!isValidDateStr(start) || !isValidDateStr(end)) {
      const msg = `日期段 ${idx + 1} 请选择有效的开始和结束日期`;
      errors.push(msg);
      rangeErrors[key] = msg;
    } else if (start > end) {
      const msg = `日期段 ${idx + 1}（${start} 至 ${end}）非法：结束日期不能早于开始日期`;
      errors.push(msg);
      rangeErrors[key] = msg;
    } else {
      parsedRanges.push({
        key,
        idx,
        start_date: start,
        end_date: end,
        time_slots: slotVal.normalized,
      });
    }

    if (!slotVal.valid) {
      errors.push(`日期段 ${idx + 1}：${slotVal.errors[0]}`);
    }
  });

  // 校验多段日期互不交叉（日期为闭区间，prev.end_date >= curr.start_date 即重叠）
  const sortedRanges = [...parsedRanges].sort((a, b) =>
    a.start_date.localeCompare(b.start_date) || a.end_date.localeCompare(b.end_date)
  );

  for (let i = 1; i < sortedRanges.length; i++) {
    const prev = sortedRanges[i - 1];
    const curr = sortedRanges[i];
    if (prev.end_date >= curr.start_date) {
      const msg = `日期范围交叉：${prev.start_date}~${prev.end_date} 与 ${curr.start_date}~${curr.end_date} 存在重叠日期`;
      errors.push(msg);
      rangeErrors[prev.key] = msg;
      rangeErrors[curr.key] = msg;
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    dailyValidation: null,
    rangeValidations,
    rangeErrors,
    normalized: {
      schedule_type: 'date_ranges',
      date_ranges: sortedRanges.map((r) => ({
        start_date: r.start_date,
        end_date: r.end_date,
        time_slots: r.time_slots,
      })),
    },
  };
}

export function formatTimeSlotsSummary(slots) {
  if (!Array.isArray(slots) || slots.length === 0) return '';
  const sorted = [...slots].sort(
    (a, b) => (parseTimeToMinutes(a.start_time) ?? 0) - (parseTimeToMinutes(b.start_time) ?? 0)
  );
  return sorted
    .map((s) => `${s.start_time}-${s.end_time}(${getIntervalMeta(s.interval_minutes).short})`)
    .join(' | ');
}

export function formatScheduleSummary(schedule) {
  if (!schedule) return '';
  if (schedule.schedule_type === 'date_ranges') {
    const ranges = schedule.date_ranges || [];
    return ranges
      .map((r) => `[${r.start_date}~${r.end_date}] ${formatTimeSlotsSummary(r.time_slots)}`)
      .join('；');
  }
  return `[每天] ${formatTimeSlotsSummary(schedule.time_slots || [])}`;
}

/**
 * 解析飞书单元格中的 JSON（向下兼容旧版纯时段数组）
 */
export function safeParseScheduleJson(jsonStr) {
  const fallback = {
    schedule_type: 'daily',
    time_slots: [],
    date_ranges: [],
  };
  if (!jsonStr || typeof jsonStr !== 'string') return fallback;
  try {
    const parsed = JSON.parse(jsonStr);
    // 兼容 v1/v2 旧版：纯数组视为 daily 模式
    if (Array.isArray(parsed)) {
      return {
        schedule_type: 'daily',
        time_slots: parsed
          .filter((s) => s && typeof s.start_time === 'string' && typeof s.end_time === 'string')
          .map((s) => ({
            id: uid('slot'),
            start_time: s.start_time,
            end_time: s.end_time,
            interval_minutes: Number(s.interval_minutes) || 10,
          })),
        date_ranges: [],
      };
    }
    if (parsed && parsed.schedule_type === 'date_ranges' && Array.isArray(parsed.date_ranges)) {
      return {
        schedule_type: 'date_ranges',
        time_slots: [],
        date_ranges: parsed.date_ranges.map((r) => ({
          id: uid('range'),
          start_date: r.start_date || '',
          end_date: r.end_date || '',
          time_slots: (r.time_slots || []).map((s) => ({
            id: uid('slot'),
            start_time: s.start_time,
            end_time: s.end_time,
            interval_minutes: Number(s.interval_minutes) || 10,
          })),
        })),
      };
    }
    if (parsed && parsed.schedule_type === 'daily' && Array.isArray(parsed.time_slots)) {
      return {
        schedule_type: 'daily',
        time_slots: parsed.time_slots.map((s) => ({
          id: uid('slot'),
          start_time: s.start_time,
          end_time: s.end_time,
          interval_minutes: Number(s.interval_minutes) || 10,
        })),
        date_ranges: [],
      };
    }
    return fallback;
  } catch {
    return fallback;
  }
}

export function formatBeijingNow() {
  const parts = new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(new Date());
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day} ${map.hour}:${map.minute}:${map.second}`;
}

export function buildExportPayload(tasks, hierarchyFields = []) {
  return {
    schema_version: '2.1.0',
    timezone: TIMEZONE,
    boundary_rule: BOUNDARY_RULE,
    exported_at: formatBeijingNow(),
    hierarchy_schema: hierarchyFields.map((f) => ({
      field_id: f.field_id,
      name: f.name,
    })),
    tasks: tasks.map((t) => {
      const sch = t.schedule || { schedule_type: 'daily', time_slots: [] };
      const schedulePayload =
        sch.schedule_type === 'date_ranges'
          ? {
              schedule_type: 'date_ranges',
              date_ranges: (sch.date_ranges || []).map((r) => ({
                start_date: r.start_date,
                end_date: r.end_date,
                time_slots: (r.time_slots || []).map((s) => ({
                  start_time: s.start_time,
                  end_time: s.end_time,
                  interval_minutes: Number(s.interval_minutes),
                })),
              })),
            }
          : {
              schedule_type: 'daily',
              time_slots: (sch.time_slots || []).map((s) => ({
                start_time: s.start_time,
                end_time: s.end_time,
                interval_minutes: Number(s.interval_minutes),
              })),
            };

      const hierarchy = {};
      hierarchyFields.forEach((f) => {
        hierarchy[f.name] = (t.hierarchy_values && t.hierarchy_values[f.field_id]) || '';
      });

      return {
        record_id: t.id,
        enabled: Boolean(t.enabled),
        hierarchy,
        rule_set_id: t.rule_set_id || '',
        rule_set_name: t.rule_set_name || '',
        schedule: schedulePayload,
        updated_at: t.updated_at || '',
      };
    }),
  };
}

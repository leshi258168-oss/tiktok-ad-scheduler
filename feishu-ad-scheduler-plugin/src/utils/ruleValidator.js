import { uid } from './scheduleValidator.js';

export const VIDEO_TYPE_OPTIONS = [
  { value: 'self_produced', label: '自产视频' },
  { value: 'non_self_produced', label: '非自产视频' },
];

export function normalizeVideoType(val) {
  const v = String(val || '').trim().toLowerCase();
  if (v === 'self_produced') return 'self_produced';
  if (v === 'non_self_produced' || v === 'creator' || v === 'other') return 'non_self_produced';
  return 'self_produced';
}

export const NEXT_DAY_RESTORE_MODES = [
  { value: 'all', label: '全部拉回（含昨日 0 单）', shortLabel: '全拉' },
  { value: 'orders_only', label: '仅昨日有出单才拉回（0 单空烧不拉）', shortLabel: '有单才拉' },
  { value: 'none', label: '不自动拉回', shortLabel: '不拉' },
];

export function getRestoreModeShortLabel(mode) {
  return NEXT_DAY_RESTORE_MODES.find((o) => o.value === mode)?.shortLabel || mode || '不拉';
}

export function makeDefaultNextDayRestore(enabled = false) {
  return {
    enabled: Boolean(enabled),
    timezone: 'America/Los_Angeles',
    restore_hour_la: 2,
    restore_minute_la: 0,
    self_produced_mode: 'all',
    non_self_produced_mode: 'orders_only',
    creator_mode: 'orders_only',
    other_mode: 'orders_only',
    max_consecutive_exclude_days: 3,
  };
}

export const BOOST_SCHEDULE_MODES = [
  { value: 'today_2222', label: '美西当天 22:22:00 结束（默认）', shortLabel: '当天22:22止' },
  { value: 'today_end', label: '美西当天 23:59:59 结束', shortLabel: '当天23:59止' },
  { value: 'hours_later', label: '自定义 XX 小时后结束', shortLabel: '按小时' },
  { value: 'next_day_time', label: '美西第二天指定时间结束', shortLabel: '次日定时止' },
  { value: 'continuous', label: '持续加热（直到计划结束）', shortLabel: '持续加热' },
];

export function getBoostScheduleLabel(boostCfg) {
  if (!boostCfg) return '';
  const mode = boostCfg.schedule_mode || 'today_2222';
  if (mode === 'today_2222') {
    return '美西当天22:22止';
  }
  if (mode === 'today_end') {
    return '美西当天23:59止';
  }
  if (mode === 'hours_later') {
    return `${boostCfg.duration_hours ?? 12}小时后止`;
  }
  if (mode === 'next_day_time') {
    const hh = String(boostCfg.next_day_end_hour_la ?? 23).padStart(2, '0');
    const mm = String(boostCfg.next_day_end_minute_la ?? 59).padStart(2, '0');
    return `次日美西${hh}:${mm}止`;
  }
  if (mode === 'continuous') {
    return '持续加热';
  }
  return '美西当天22:22止';
}

export function makeDefaultBoostStartRules() {
  return [
    {
      id: uid('bstart'),
      rule_code: 'boost_high_order_low_cpa',
      name: '高转化低CPA加热',
      action: 'boost_start',
      enabled: true,
      logic: 'AND',
      conditions: [
        { id: uid('c'), metric: 'orders', op: '>=', value_type: 'constant', value: 2, base_metric: 'target_cpa', offset: 0, ratio: 40 },
        { id: uid('c'), metric: 'cpa', op: '<=', value_type: 'formula_ratio', value: 0, base_metric: 'target_cpa', offset: 0, ratio: 40 },
      ],
    },
  ];
}

export function makeDefaultBoostStopRules() {
  return [
    {
      id: uid('bstop'),
      rule_code: 'boost_cpa_over_line',
      name: 'CPA超线停止加热',
      action: 'boost_stop',
      enabled: true,
      logic: 'AND',
      conditions: [
        { id: uid('c'), metric: 'cpa', op: '>=', value_type: 'formula_ratio', value: 0, base_metric: 'target_cpa', offset: 0, ratio: 80 },
      ],
    },
  ];
}

export function makeDefaultModuleSwitches(overrides = {}) {
  return {
    exclude_enabled: true,
    pullback_enabled: true,
    next_day_restore_enabled: false,
    boost_start_enabled: false,
    boost_stop_enabled: false,
    ...overrides,
  };
}

export function resolveModuleSwitches(cfg = {}) {
  const raw =
    cfg?.module_switches && typeof cfg.module_switches === 'object' ? cfg.module_switches : {};
  const ndr =
    cfg?.next_day_restore && typeof cfg.next_day_restore === 'object' ? cfg.next_day_restore : {};
  const bc = cfg?.boost_config && typeof cfg.boost_config === 'object' ? cfg.boost_config : {};
  const legacyBoost = Boolean(bc.enabled);
  return {
    exclude_enabled: 'exclude_enabled' in raw ? Boolean(raw.exclude_enabled) : true,
    pullback_enabled: 'pullback_enabled' in raw ? Boolean(raw.pullback_enabled) : true,
    next_day_restore_enabled:
      'next_day_restore_enabled' in raw
        ? Boolean(raw.next_day_restore_enabled)
        : Boolean(ndr.enabled),
    boost_start_enabled:
      'boost_start_enabled' in raw
        ? Boolean(raw.boost_start_enabled)
        : 'start_enabled' in bc
          ? Boolean(bc.start_enabled)
          : legacyBoost,
    boost_stop_enabled:
      'boost_stop_enabled' in raw
        ? Boolean(raw.boost_stop_enabled)
        : 'stop_enabled' in bc
          ? Boolean(bc.stop_enabled)
          : legacyBoost,
  };
}

export function makeDefaultBoostConfig(enabled = false) {
  return {
    enabled: Boolean(enabled),
    start_enabled: Boolean(enabled),
    stop_enabled: Boolean(enabled),
    daily_budget_usd: 10,
    schedule_mode: 'today_2222',
    duration_hours: 12,
    next_day_end_hour_la: 23,
    next_day_end_minute_la: 59,
    timezone: 'America/Los_Angeles',
    max_concurrent_videos: '',
    allow_reboost_same_day: false,
    stop_scope: 'all_active',
    start_rules: makeDefaultBoostStartRules(),
    stop_rules: makeDefaultBoostStopRules(),
  };
}

export const RULE_METRICS = [
  { value: 'video_type', label: '视频类型', unit: '', kind: 'enum' },
  { value: 'online_hours', label: '上架时长 (小时)', unit: 'h', kind: 'number' },
  { value: 'cost', label: '消耗成本 ($)', unit: '$', kind: 'number' },
  { value: 'orders', label: '出单数量', unit: '单', kind: 'number' },
  { value: 'cpa', label: 'CPA ($)', unit: '$', kind: 'number' },
];

export const RULE_OPERATORS = [
  { value: '<=', label: '≤' },
  { value: '<', label: '<' },
  { value: '>=', label: '≥' },
  { value: '>', label: '>' },
  { value: '==', label: '=' },
  { value: '!=', label: '≠' },
];

export const ENUM_OPERATORS = [
  { value: '==', label: '等于' },
  { value: '!=', label: '不等于' },
];

export const FORMULA_BASES = [
  { value: 'target_cpa', label: '目标CPA' },
];

export function getMetricMeta(metric) {
  return (
    RULE_METRICS.find((m) => m.value === metric) || {
      value: metric,
      label: metric,
      unit: '',
      kind: 'number',
    }
  );
}

export function getVideoTypeLabel(val) {
  const norm = normalizeVideoType(val);
  return VIDEO_TYPE_OPTIONS.find((o) => o.value === norm)?.label || val || '未知类型';
}

export function getOpLabel(op, isEnum = false) {
  const list = isEnum ? ENUM_OPERATORS : RULE_OPERATORS;
  return list.find((o) => o.value === op)?.label || op;
}

export function deriveCategory(rules = [], blacklistVids = [], nextDayRestore = null) {
  const hasExclude = (rules || []).some((r) => r.action !== 'pullback');
  const hasPullback =
    (rules || []).some((r) => r.action === 'pullback') ||
    (blacklistVids || []).length > 0 ||
    Boolean(nextDayRestore?.enabled);
  if (hasExclude && hasPullback) return 'composite';
  if (hasExclude) return 'exclude';
  if (hasPullback) return 'pullback';
  return 'composite';
}

export function getCategoryLabel(cat) {
  if (cat === 'exclude') return '排除策略';
  if (cat === 'pullback') return '拉回策略';
  return '排除 + 拉回';
}

export function parseBlacklistVids(input) {
  if (Array.isArray(input)) {
    return Array.from(
      new Set(input.map((v) => String(v ?? '').trim()).filter(Boolean))
    );
  }
  if (!input || typeof input !== 'string') return [];
  const parts = input.split(/[\s,，;；\n\r]+/g).map((s) => s.trim()).filter(Boolean);
  return Array.from(new Set(parts));
}

export function makeEmptyCondition(action = 'exclude') {
  if (action === 'pullback') {
    return {
      id: uid('cond'),
      metric: 'video_type',
      op: '==',
      value_type: 'enum',
      value: 'self_produced',
      base_metric: 'target_cpa',
      offset: 0,
      ratio: 80,
    };
  }
  if (action === 'boost_start') {
    return {
      id: uid('cond'),
      metric: 'cpa',
      op: '<=',
      value_type: 'formula_ratio',
      value: 0,
      base_metric: 'target_cpa',
      offset: 0,
      ratio: 40,
    };
  }
  if (action === 'boost_stop') {
    return {
      id: uid('cond'),
      metric: 'cpa',
      op: '>=',
      value_type: 'formula_ratio',
      value: 0,
      base_metric: 'target_cpa',
      offset: 0,
      ratio: 80,
    };
  }
  return {
    id: uid('cond'),
    metric: 'cost',
    op: '>=',
    value_type: 'constant',
    value: 10,
    base_metric: 'target_cpa',
    offset: 0,
    ratio: 80,
  };
}

export function makeEmptyRuleItem(action = 'exclude') {
  return {
    id: uid('sitem'),
    rule_code: `${action}_${Math.random().toString(36).slice(2, 6)}`,
    name: '',
    action,
    enabled: true,
    logic: 'AND',
    conditions: [makeEmptyCondition(action)],
  };
}

export function makeGmvMaxTemplate() {
  return {
    name: 'GMV Max-美国完整策略 v3.2',
    enabled: true,
    module_switches: makeDefaultModuleSwitches({
      exclude_enabled: true,
      pullback_enabled: true,
      next_day_restore_enabled: true,
      boost_start_enabled: false,
      boost_stop_enabled: false,
    }),
    global_params: {
      target_roi: null,
      target_cpa_basis: 'shop_7d_full_day_aov',
      daily_exclude_limit: 100,
    },
    pullback_blacklist_vids: [],
    next_day_restore: makeDefaultNextDayRestore(true),
    boost_config: makeDefaultBoostConfig(false),
    rules: [
      {
        id: uid('sitem'),
        rule_code: 'new_zero_order_burn',
        name: '新素材空烧',
        action: 'exclude',
        enabled: true,
        logic: 'AND',
        conditions: [
          { id: uid('c'), metric: 'online_hours', op: '<=', value_type: 'constant', value: 72, base_metric: 'target_cpa', offset: 0, ratio: 80 },
          { id: uid('c'), metric: 'cost', op: '>=', value_type: 'constant', value: 18, base_metric: 'target_cpa', offset: 0, ratio: 80 },
          { id: uid('c'), metric: 'orders', op: '==', value_type: 'constant', value: 0, base_metric: 'target_cpa', offset: 0, ratio: 80 },
        ],
      },
      {
        id: uid('sitem'),
        rule_code: 'old_zero_order_burn',
        name: '老素材空烧',
        action: 'exclude',
        enabled: true,
        logic: 'AND',
        conditions: [
          { id: uid('c'), metric: 'online_hours', op: '>', value_type: 'constant', value: 72, base_metric: 'target_cpa', offset: 0, ratio: 80 },
          { id: uid('c'), metric: 'cost', op: '>=', value_type: 'constant', value: 9, base_metric: 'target_cpa', offset: 0, ratio: 80 },
          { id: uid('c'), metric: 'orders', op: '==', value_type: 'constant', value: 0, base_metric: 'target_cpa', offset: 0, ratio: 80 },
        ],
      },
      {
        id: uid('sitem'),
        rule_code: 'new_cpa_over_target',
        name: '新素材CPA超目标',
        action: 'exclude',
        enabled: true,
        logic: 'AND',
        conditions: [
          { id: uid('c'), metric: 'online_hours', op: '<=', value_type: 'constant', value: 72, base_metric: 'target_cpa', offset: 0, ratio: 80 },
          { id: uid('c'), metric: 'orders', op: '>=', value_type: 'constant', value: 1, base_metric: 'target_cpa', offset: 0, ratio: 80 },
          { id: uid('c'), metric: 'cpa', op: '>=', value_type: 'formula_offset', value: 0, base_metric: 'target_cpa', offset: 2, ratio: 80 },
        ],
      },
      {
        id: uid('sitem'),
        rule_code: 'old_cpa_over_target',
        name: '老素材CPA超目标',
        action: 'exclude',
        enabled: true,
        logic: 'AND',
        conditions: [
          { id: uid('c'), metric: 'online_hours', op: '>', value_type: 'constant', value: 72, base_metric: 'target_cpa', offset: 0, ratio: 80 },
          { id: uid('c'), metric: 'orders', op: '>=', value_type: 'constant', value: 1, base_metric: 'target_cpa', offset: 0, ratio: 80 },
          { id: uid('c'), metric: 'cpa', op: '>=', value_type: 'formula_offset', value: 0, base_metric: 'target_cpa', offset: 1, ratio: 80 },
        ],
      },
      {
        id: uid('sitem'),
        rule_code: 'self_video_low_cpa_pullback',
        name: '自产视频低CPA拉回',
        action: 'pullback',
        enabled: true,
        logic: 'AND',
        conditions: [
          { id: uid('c'), metric: 'video_type', op: '==', value_type: 'enum', value: 'self_produced', base_metric: 'target_cpa', offset: 0, ratio: 80 },
          { id: uid('c'), metric: 'cpa', op: '<=', value_type: 'formula_ratio', value: 0, base_metric: 'target_cpa', offset: 0, ratio: 80 },
          { id: uid('c'), metric: 'orders', op: '>=', value_type: 'constant', value: 1, base_metric: 'target_cpa', offset: 0, ratio: 80 },
        ],
      },
      {
        id: uid('sitem'),
        rule_code: 'self_video_zero_cpa_pullback',
        name: '自产视频0成本出单拉回',
        action: 'pullback',
        enabled: true,
        logic: 'AND',
        conditions: [
          { id: uid('c'), metric: 'video_type', op: '==', value_type: 'enum', value: 'self_produced', base_metric: 'target_cpa', offset: 0, ratio: 80 },
          { id: uid('c'), metric: 'cpa', op: '==', value_type: 'constant', value: 0, base_metric: 'target_cpa', offset: 0, ratio: 80 },
          { id: uid('c'), metric: 'orders', op: '>=', value_type: 'constant', value: 1, base_metric: 'target_cpa', offset: 0, ratio: 80 },
        ],
      },
    ],
  };
}

export function formatConditionText(cond) {
  const m = getMetricMeta(cond.metric);
  const shortName = m.label.split(' ')[0];
  if (m.kind === 'enum' || cond.value_type === 'enum') {
    const opText = getOpLabel(cond.op, true);
    return `${shortName}${opText === '等于' ? '=' : '≠'}${getVideoTypeLabel(cond.value)}`;
  }

  const op = getOpLabel(cond.op, false);
  if (cond.value_type === 'formula_ratio') {
    const base = FORMULA_BASES.find((b) => b.value === cond.base_metric)?.label || cond.base_metric;
    const raw = Number(cond.ratio);
    const pct = Number.isFinite(raw) ? (raw <= 5 ? Math.round(raw * 10000) / 100 : raw) : 0;
    return `${shortName}${op}${base}×${pct}%`;
  }
  if (cond.value_type === 'formula_offset' || cond.value_type === 'formula') {
    const base = FORMULA_BASES.find((b) => b.value === cond.base_metric)?.label || cond.base_metric;
    const off = Number(cond.offset) || 0;
    if (off === 0) return `${shortName}${op}${base}`;
    return `${shortName}${op}${base}${off > 0 ? '+' : ''}$${off}`;
  }

  const val = Number(cond.value);
  if (m.unit === '$') return `${shortName}${op}$${val}`;
  return `${shortName}${op}${val}${m.unit}`;
}

export function formatRuleSetSummary(config) {
  if (!config) return '';
  const gp = config.global_params || {};
  const headBits = [];
  if (gp.daily_exclude_limit !== null && gp.daily_exclude_limit !== undefined && gp.daily_exclude_limit !== '') {
    headBits.push(`排除上限:${gp.daily_exclude_limit}/日`);
  }
  const parts = [];
  if (headBits.length > 0) parts.push(headBits.join(' · '));

  const vids = parseBlacklistVids(config.pullback_blacklist_vids);
  if (vids.length > 0) {
    parts.push(`黑名单VID:${vids.length}个(永不拉回)`);
  }
  const ndr = config.next_day_restore;
  if (ndr?.enabled) {
    const hh = String(ndr.restore_hour_la ?? 2).padStart(2, '0');
    const mm = String(ndr.restore_minute_la ?? 0).padStart(2, '0');
    const streakNote = ndr.max_consecutive_exclude_days
      ? `, 连续≥${ndr.max_consecutive_exclude_days}天停拉`
      : '';
    const nonSelfMode = ndr.non_self_produced_mode || ndr.creator_mode || ndr.other_mode || 'orders_only';
    parts.push(
      `[次日拉回] 美西${hh}:${mm}(自产:${getRestoreModeShortLabel(ndr.self_produced_mode)}/非自产:${getRestoreModeShortLabel(nonSelfMode)}${streakNote})`
    );
  }
  const activeItems = (config.rules || []).filter((r) => r.enabled !== false);
  const excludeList = activeItems.filter((r) => r.action !== 'pullback');
  const pullbackList = activeItems.filter((r) => r.action === 'pullback');

  if (excludeList.length > 0) {
    parts.push(
      `[排除] ` +
        excludeList
          .map((r) => `${r.name || '未命名'}(${(r.conditions || []).map(formatConditionText).join(', ')})`)
          .join(' | ')
    );
  }
  if (pullbackList.length > 0) {
    parts.push(
      `[拉回] ` +
        pullbackList
          .map((r) => `${r.name || '未命名'}(${(r.conditions || []).map(formatConditionText).join(', ')})`)
          .join(' | ')
    );
  }
  const bc = config.boost_config;
  if (bc?.enabled) {
    const capTxt = bc.max_concurrent_videos ? `, 上限${bc.max_concurrent_videos}条` : '';
    const reTxt = bc.allow_reboost_same_day ? ', 允许当日复加' : ', 停后当日不复加';
    parts.push(
      `[加热] $${bc.daily_budget_usd ?? 10}/日 · ${getBoostScheduleLabel(bc)}${capTxt}${reTxt}`
    );
  }
  return parts.join(' | ');
}

function normalizeRuleListForSave(ruleItems, labelPrefix, defaultAction, errors, validateEnabled = true) {
  const out = [];
  (ruleItems || []).forEach((r, rIdx) => {
    if (validateEnabled && !r.name?.trim()) {
      errors.push(`有未填写名称的${labelPrefix}`);
    }
    const conds = r.conditions || [];
    if (validateEnabled && conds.length === 0) {
      errors.push(`${labelPrefix}「${r.name || '未命名'}」至少需要 1 个判定条件`);
    }
    const cleanConds = conds.map((c, cIdx) => {
      const meta = getMetricMeta(c.metric);
      if (meta.kind === 'enum') {
        const enumVal = String(c.value || '').trim();
        if (validateEnabled && !enumVal) {
          errors.push(`${labelPrefix}「${r.name || '未命名'}」条件 ${cIdx + 1} 请选择视频类型`);
        }
        return {
          metric: c.metric,
          op: c.op === '!=' ? '!=' : '==',
          value_type: 'enum',
          value: enumVal ? normalizeVideoType(enumVal) : 'self_produced',
        };
      }

      if (c.value_type === 'formula_ratio') {
        const rawPct = Number(c.ratio);
        if (validateEnabled && (!Number.isFinite(rawPct) || rawPct <= 0 || rawPct > 500)) {
          errors.push(`${labelPrefix}「${r.name || '未命名'}」条件 ${cIdx + 1} 的目标CPA百分比必须在 1%–500% 之间`);
        }
        const ratioDecimal = Number.isFinite(rawPct) ? Math.round((rawPct / 100) * 10000) / 10000 : 0.8;
        return {
          metric: c.metric,
          op: c.op,
          value_type: 'formula_ratio',
          base_metric: c.base_metric || 'target_cpa',
          ratio: ratioDecimal,
        };
      }

      if (c.value_type === 'formula_offset' || c.value_type === 'formula') {
        const off = Number(c.offset);
        if (validateEnabled && !Number.isFinite(off)) {
          errors.push(`${labelPrefix}「${r.name || '未命名'}」条件 ${cIdx + 1} 的偏移量必须是有效数字`);
        }
        return {
          metric: c.metric,
          op: c.op,
          value_type: 'formula_offset',
          base_metric: c.base_metric || 'target_cpa',
          offset: Number.isFinite(off) ? off : 0,
        };
      }

      const val = Number(c.value);
      if (validateEnabled && (!Number.isFinite(val) || val < 0)) {
        errors.push(`${labelPrefix}「${r.name || '未命名'}」条件 ${cIdx + 1} 的阈值必须为非负数字`);
      }
      return {
        metric: c.metric,
        op: c.op,
        value_type: 'constant',
        value: Number.isFinite(val) ? val : 0,
      };
    });

    out.push({
      rule_code: (r.rule_code || `${defaultAction}_${rIdx + 1}`).trim(),
      name: (r.name || '').trim(),
      action: defaultAction,
      enabled: r.enabled !== false,
      logic: 'AND',
      conditions: cleanConds,
    });
  });
  return out;
}

function hydrateConditionsForUi(conditions = []) {
  return (conditions || []).map((c) => {
    const meta = getMetricMeta(c.metric);
    let vType = c.value_type;
    if (vType === 'formula') vType = 'formula_offset';
    if (meta.kind === 'enum') vType = 'enum';
    let uiRatio = 80;
    if (c.ratio !== undefined && Number.isFinite(Number(c.ratio))) {
      const num = Number(c.ratio);
      uiRatio = num <= 5 ? Math.round(num * 10000) / 100 : num;
    }
    return {
      ...c,
      id: uid('cond'),
      value_type: vType || 'constant',
      value: meta.kind === 'enum' ? normalizeVideoType(c.value) : (c.value ?? 0),
      base_metric: c.base_metric || 'target_cpa',
      offset: c.offset ?? 0,
      ratio: uiRatio,
    };
  });
}

export function validateRuleSet(ruleSet) {
  const errors = [];
  if (!ruleSet?.name?.trim()) {
    errors.push('请填写策略名称');
  }
  const gp = ruleSet?.global_params || {};

  const limitBlank =
    gp.daily_exclude_limit === '' ||
    gp.daily_exclude_limit === null ||
    gp.daily_exclude_limit === undefined;
  let limit = null;
  if (!limitBlank) {
    limit = Number(gp.daily_exclude_limit);
    if (!Number.isFinite(limit) || limit < 1 || !Number.isInteger(limit)) {
      errors.push('全局参数「每日排除上限」必须为正整数');
    }
  }

  const sw = resolveModuleSwitches(ruleSet);
  const rules = ruleSet?.rules || [];
  const cleanBlacklistVids = parseBlacklistVids(ruleSet?.pullback_blacklist_vids);
  const normalizedRules = [];

  rules.forEach((r, rIdx) => {
    const isPullback = r.action === 'pullback';
    const labelPrefix = isPullback ? '拉回策略' : '排除策略';
    const shouldValidate = isPullback ? sw.pullback_enabled : sw.exclude_enabled;
    if (shouldValidate && !r.name?.trim()) {
      errors.push(`有未填写名称的${labelPrefix}`);
    }
    const conds = r.conditions || [];
    if (shouldValidate && conds.length === 0) {
      errors.push(`${labelPrefix}「${r.name || '未命名'}」至少需要 1 个判定条件`);
    }
    const cleanConds = conds.map((c, cIdx) => {
      const meta = getMetricMeta(c.metric);
      if (meta.kind === 'enum') {
        const enumVal = String(c.value || '').trim();
        if (shouldValidate && !enumVal) {
          errors.push(`${labelPrefix}「${r.name || '未命名'}」条件 ${cIdx + 1} 请选择视频类型`);
        }
        return {
          metric: c.metric,
          op: c.op === '!=' ? '!=' : '==',
          value_type: 'enum',
          value: enumVal ? normalizeVideoType(enumVal) : 'self_produced',
        };
      }

      if (c.value_type === 'formula_ratio') {
        const rawPct = Number(c.ratio);
        if (shouldValidate && (!Number.isFinite(rawPct) || rawPct <= 0 || rawPct > 500)) {
          errors.push(`${labelPrefix}「${r.name || '未命名'}」条件 ${cIdx + 1} 的目标CPA百分比必须在 1%–500% 之间`);
        }
        const safePct = Number.isFinite(rawPct) && rawPct > 0 ? rawPct : 80;
        const ratioDecimal = Math.round((safePct / 100) * 10000) / 10000;
        return {
          metric: c.metric,
          op: c.op,
          value_type: 'formula_ratio',
          base_metric: c.base_metric || 'target_cpa',
          ratio: ratioDecimal,
        };
      }

      if (c.value_type === 'formula_offset' || c.value_type === 'formula') {
        const off = Number(c.offset);
        if (shouldValidate && !Number.isFinite(off)) {
          errors.push(`${labelPrefix}「${r.name || '未命名'}」条件 ${cIdx + 1} 的偏移量必须是有效数字`);
        }
        return {
          metric: c.metric,
          op: c.op,
          value_type: 'formula_offset',
          base_metric: c.base_metric || 'target_cpa',
          offset: Number.isFinite(off) ? off : 0,
        };
      }

      const val = Number(c.value);
      if (shouldValidate && (!Number.isFinite(val) || val < 0)) {
        errors.push(`${labelPrefix}「${r.name || '未命名'}」条件 ${cIdx + 1} 的阈值必须为非负数字`);
      }
      return {
        metric: c.metric,
        op: c.op,
        value_type: 'constant',
        value: Number.isFinite(val) && val >= 0 ? val : 0,
      };
    });

    normalizedRules.push({
      rule_code: (r.rule_code || `strategy_${rIdx + 1}`).trim(),
      name: (r.name || '').trim(),
      action: isPullback ? 'pullback' : 'exclude',
      enabled: r.enabled !== false,
      logic: 'AND',
      conditions: cleanConds,
    });
  });

  const rawNdr = ruleSet?.next_day_restore || makeDefaultNextDayRestore(false);
  const ndrEnabled = Boolean(sw.next_day_restore_enabled);
  const ndrHour = Number(rawNdr.restore_hour_la ?? 2);
  const ndrMin = Number(rawNdr.restore_minute_la ?? 0);
  const validModes = new Set(NEXT_DAY_RESTORE_MODES.map((m) => m.value));
  const selfMode = validModes.has(rawNdr.self_produced_mode) ? rawNdr.self_produced_mode : 'all';
  const rawNonSelfMode = rawNdr.non_self_produced_mode || rawNdr.creator_mode || rawNdr.other_mode;
  const nonSelfMode = validModes.has(rawNonSelfMode) ? rawNonSelfMode : 'orders_only';

  const maxDaysBlank =
    rawNdr.max_consecutive_exclude_days === '' ||
    rawNdr.max_consecutive_exclude_days === null ||
    rawNdr.max_consecutive_exclude_days === undefined;
  let maxDays = null;
  if (!maxDaysBlank) {
    maxDays = Number(rawNdr.max_consecutive_exclude_days);
    if (!Number.isFinite(maxDays) || maxDays < 1 || !Number.isInteger(maxDays)) {
      errors.push('次日自动拉回「连续排除停拉上限」必须为正整数（或留空不限制）');
    }
  }
  if (ndrEnabled) {
    if (!Number.isInteger(ndrHour) || ndrHour < 0 || ndrHour > 23) {
      errors.push('次日自动拉回「美西小时」必须在 0–23 之间');
    }
    if (!Number.isInteger(ndrMin) || ndrMin < 0 || ndrMin > 59) {
      errors.push('次日自动拉回「美西分钟」必须在 0–59 之间');
    }
  }

  const normalizedNextDayRestore = {
    enabled: ndrEnabled,
    timezone: 'America/Los_Angeles',
    restore_hour_la: Number.isInteger(ndrHour) && ndrHour >= 0 && ndrHour <= 23 ? ndrHour : 2,
    restore_minute_la: Number.isInteger(ndrMin) && ndrMin >= 0 && ndrMin <= 59 ? ndrMin : 0,
    self_produced_mode: selfMode,
    non_self_produced_mode: nonSelfMode,
    creator_mode: nonSelfMode,
    other_mode: nonSelfMode,
    max_consecutive_exclude_days: maxDays,
  };

  const rawBoost = ruleSet?.boost_config || makeDefaultBoostConfig(false);
  const boostStartEnabled = Boolean(sw.boost_start_enabled);
  const boostStopEnabled = Boolean(sw.boost_stop_enabled);
  const boostAnyEnabled = boostStartEnabled || boostStopEnabled;
  const validBoostScheduleModes = new Set(BOOST_SCHEDULE_MODES.map((m) => m.value));
  const boostScheduleMode = validBoostScheduleModes.has(rawBoost.schedule_mode)
    ? rawBoost.schedule_mode
    : 'today_2222';

  const budgetVal = Number(rawBoost.daily_budget_usd);
  if (boostStartEnabled && (!Number.isFinite(budgetVal) || budgetVal < 10)) {
    errors.push('开启加热「单条视频加热日预算」必须 ≥ 10 USD（TikTok 官方最低要求）');
  }

  const durHours = Number(rawBoost.duration_hours);
  if (boostStartEnabled && boostScheduleMode === 'hours_later') {
    if (!Number.isFinite(durHours) || durHours <= 0 || durHours > 720) {
      errors.push('开启加热「自定义加热时长」必须在 0.5–720 小时之间');
    }
  }

  const nextDayHour = Number(rawBoost.next_day_end_hour_la ?? 23);
  const nextDayMin = Number(rawBoost.next_day_end_minute_la ?? 59);
  if (boostStartEnabled && boostScheduleMode === 'next_day_time') {
    if (!Number.isInteger(nextDayHour) || nextDayHour < 0 || nextDayHour > 23) {
      errors.push('开启加热「第二天结束小时」必须在 0–23 之间');
    }
    if (!Number.isInteger(nextDayMin) || nextDayMin < 0 || nextDayMin > 59) {
      errors.push('开启加热「第二天结束分钟」必须在 0–59 之间');
    }
  }

  const maxConcBlank =
    rawBoost.max_concurrent_videos === '' ||
    rawBoost.max_concurrent_videos === null ||
    rawBoost.max_concurrent_videos === undefined;
  let maxConcurrent = null;
  if (!maxConcBlank) {
    maxConcurrent = Number(rawBoost.max_concurrent_videos);
    if (
      boostStartEnabled &&
      (!Number.isFinite(maxConcurrent) || !Number.isInteger(maxConcurrent) || maxConcurrent < 1 || maxConcurrent > 100)
    ) {
      errors.push('开启加热「单计划同时加热视频上限」必须为 1–100 的正整数（或留空不限制）');
    }
  }

  const normalizedBoostStartRules = normalizeRuleListForSave(
    rawBoost.start_rules || [],
    '执行加热规则',
    'boost_start',
    errors,
    boostStartEnabled
  );
  const normalizedBoostStopRules = normalizeRuleListForSave(
    rawBoost.stop_rules || [],
    '停止加热规则',
    'boost_stop',
    errors,
    boostStopEnabled
  );

  if (boostStartEnabled && normalizedBoostStartRules.length === 0) {
    errors.push('已开启「开启加热」，请至少保留 1 条执行加热规则');
  }
  if (boostStopEnabled && normalizedBoostStopRules.length === 0) {
    errors.push('已开启「停止加热」，请至少保留 1 条停止加热规则');
  }

  const normalizedModuleSwitches = {
    exclude_enabled: Boolean(sw.exclude_enabled),
    pullback_enabled: Boolean(sw.pullback_enabled),
    next_day_restore_enabled: ndrEnabled,
    boost_start_enabled: boostStartEnabled,
    boost_stop_enabled: boostStopEnabled,
  };

  const normalizedBoostConfig = {
    enabled: boostAnyEnabled,
    start_enabled: boostStartEnabled,
    stop_enabled: boostStopEnabled,
    daily_budget_usd: Number.isFinite(budgetVal) && budgetVal >= 10 ? Math.round(budgetVal * 100) / 100 : 10,
    schedule_mode: boostScheduleMode,
    duration_hours: Number.isFinite(durHours) && durHours > 0 ? Math.round(durHours * 100) / 100 : 12,
    next_day_end_hour_la: Number.isInteger(nextDayHour) && nextDayHour >= 0 && nextDayHour <= 23 ? nextDayHour : 23,
    next_day_end_minute_la: Number.isInteger(nextDayMin) && nextDayMin >= 0 && nextDayMin <= 59 ? nextDayMin : 59,
    timezone: 'America/Los_Angeles',
    max_concurrent_videos: Number.isInteger(maxConcurrent) && maxConcurrent >= 1 ? maxConcurrent : null,
    allow_reboost_same_day: Boolean(rawBoost.allow_reboost_same_day),
    stop_scope: 'all_active',
    start_rules: normalizedBoostStartRules,
    stop_rules: normalizedBoostStopRules,
  };

  const derivedCat = deriveCategory(normalizedRules, cleanBlacklistVids, normalizedNextDayRestore);

  return {
    valid: errors.length === 0,
    errors,
    normalized: {
      schema_version: '1.5.0',
      rule_set_id: ruleSet.rule_set_id || '',
      rule_set_name: (ruleSet.name || '').trim(),
      category: derivedCat,
      module_switches: normalizedModuleSwitches,
      global_params: {
        target_roi: null,
        target_cpa_basis: gp.target_cpa_basis || 'shop_7d_full_day_aov',
        daily_exclude_limit: limit,
      },
      pullback_blacklist_vids: cleanBlacklistVids,
      next_day_restore: normalizedNextDayRestore,
      boost_config: normalizedBoostConfig,
      rules: normalizedRules,
    },
  };
}

export function safeParseRuleConfigJson(
  rawJson,
  fallbackName = '',
  fallbackCategory = 'composite',
  fallbackId = ''
) {
  const empty = {
    schema_version: '1.5.0',
    rule_set_id: fallbackId,
    rule_set_name: fallbackName,
    category: fallbackCategory,
    module_switches: makeDefaultModuleSwitches(),
    global_params: {
      target_roi: null,
      target_cpa_basis: 'shop_7d_full_day_aov',
      daily_exclude_limit: null,
    },
    pullback_blacklist_vids: [],
    next_day_restore: makeDefaultNextDayRestore(false),
    boost_config: makeDefaultBoostConfig(false),
    rules: [],
  };
  if (!rawJson || typeof rawJson !== 'string') return empty;
  try {
    const parsed = JSON.parse(rawJson);
    const parsedSwitches = resolveModuleSwitches(parsed);
    const pgp = parsed.global_params || {};
    const pndr = parsed.next_day_restore;
    const parsedNdr = pndr && typeof pndr === 'object'
      ? {
          ...makeDefaultNextDayRestore(false),
          ...pndr,
          enabled: parsedSwitches.next_day_restore_enabled,
          non_self_produced_mode: pndr.non_self_produced_mode || pndr.creator_mode || pndr.other_mode || 'orders_only',
          restore_hour_la: Number.isFinite(Number(pndr.restore_hour_la)) ? Number(pndr.restore_hour_la) : 2,
          restore_minute_la: Number.isFinite(Number(pndr.restore_minute_la)) ? Number(pndr.restore_minute_la) : 0,
          max_consecutive_exclude_days:
            pndr.max_consecutive_exclude_days === null || pndr.max_consecutive_exclude_days === undefined
              ? null
              : Number(pndr.max_consecutive_exclude_days),
        }
      : makeDefaultNextDayRestore(parsedSwitches.next_day_restore_enabled);
    const pbc = parsed.boost_config;
    const parsedBoost = pbc && typeof pbc === 'object'
      ? {
          ...makeDefaultBoostConfig(false),
          ...pbc,
          enabled: parsedSwitches.boost_start_enabled || parsedSwitches.boost_stop_enabled,
          start_enabled: parsedSwitches.boost_start_enabled,
          stop_enabled: parsedSwitches.boost_stop_enabled,
          daily_budget_usd: Number.isFinite(Number(pbc.daily_budget_usd)) ? Number(pbc.daily_budget_usd) : 10,
          schedule_mode: pbc.schedule_mode || 'today_2222',
          duration_hours: Number.isFinite(Number(pbc.duration_hours)) ? Number(pbc.duration_hours) : 12,
          next_day_end_hour_la: Number.isFinite(Number(pbc.next_day_end_hour_la)) ? Number(pbc.next_day_end_hour_la) : 23,
          next_day_end_minute_la: Number.isFinite(Number(pbc.next_day_end_minute_la)) ? Number(pbc.next_day_end_minute_la) : 59,
          max_concurrent_videos:
            pbc.max_concurrent_videos === null || pbc.max_concurrent_videos === undefined
              ? ''
              : Number(pbc.max_concurrent_videos),
          allow_reboost_same_day: Boolean(pbc.allow_reboost_same_day),
          stop_scope: 'all_active',
          start_rules: Array.isArray(pbc.start_rules)
            ? pbc.start_rules.map((r) => ({
                ...r,
                id: uid('bstart'),
                action: 'boost_start',
                conditions: hydrateConditionsForUi(r.conditions),
              }))
            : makeDefaultBoostStartRules(),
          stop_rules: Array.isArray(pbc.stop_rules)
            ? pbc.stop_rules.map((r) => ({
                ...r,
                id: uid('bstop'),
                action: 'boost_stop',
                conditions: hydrateConditionsForUi(r.conditions),
              }))
            : makeDefaultBoostStopRules(),
        }
      : makeDefaultBoostConfig(false);
    return {
      ...empty,
      ...parsed,
      module_switches: parsedSwitches,
      global_params: {
        target_roi: pgp.target_roi ?? null,
        target_cpa_basis: pgp.target_cpa_basis || 'shop_7d_full_day_aov',
        daily_exclude_limit: pgp.daily_exclude_limit ?? null,
      },
      pullback_blacklist_vids: parseBlacklistVids(parsed.pullback_blacklist_vids),
      next_day_restore: parsedNdr,
      boost_config: parsedBoost,
      rules: (parsed.rules || []).map((r) => ({
        ...r,
        id: uid('sitem'),
        action: r.action === 'pullback' ? 'pullback' : 'exclude',
        conditions: hydrateConditionsForUi(r.conditions),
      })),
    };
  } catch {
    return empty;
  }
}

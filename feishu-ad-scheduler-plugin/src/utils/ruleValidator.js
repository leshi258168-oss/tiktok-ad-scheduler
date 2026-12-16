import { uid } from './scheduleValidator.js';

export const VIDEO_TYPE_OPTIONS = [
  { value: 'self_produced', label: '自产视频' },
  { value: 'creator', label: '达人视频' },
  { value: 'other', label: '其他视频' },
];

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
  return VIDEO_TYPE_OPTIONS.find((o) => o.value === val)?.label || val || '未知类型';
}

export function getOpLabel(op, isEnum = false) {
  const list = isEnum ? ENUM_OPERATORS : RULE_OPERATORS;
  return list.find((o) => o.value === op)?.label || op;
}

export function deriveCategory(rules = [], blacklistVids = []) {
  const hasExclude = (rules || []).some((r) => r.action !== 'pullback');
  const hasPullback = (rules || []).some((r) => r.action === 'pullback') || (blacklistVids || []).length > 0;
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
    global_params: {
      target_roi: 8.2,
      target_cpa_basis: 'shop_7d_full_day_aov',
      daily_exclude_limit: 100,
    },
    pullback_blacklist_vids: [],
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
  if (gp.target_roi !== null && gp.target_roi !== undefined && gp.target_roi !== '') {
    headBits.push(`ROI:${gp.target_roi}`);
  }
  if (gp.daily_exclude_limit !== null && gp.daily_exclude_limit !== undefined && gp.daily_exclude_limit !== '') {
    headBits.push(`排除上限:${gp.daily_exclude_limit}/日`);
  }
  const parts = [];
  if (headBits.length > 0) parts.push(headBits.join(' · '));

  const vids = parseBlacklistVids(config.pullback_blacklist_vids);
  if (vids.length > 0) {
    parts.push(`黑名单VID:${vids.length}个(永不拉回)`);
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
  return parts.join(' | ');
}

export function validateRuleSet(ruleSet) {
  const errors = [];
  if (!ruleSet?.name?.trim()) {
    errors.push('请填写策略名称');
  }
  const gp = ruleSet?.global_params || {};

  const roiBlank = gp.target_roi === '' || gp.target_roi === null || gp.target_roi === undefined;
  let roi = null;
  if (!roiBlank) {
    roi = Number(gp.target_roi);
    if (!Number.isFinite(roi) || roi <= 0) {
      errors.push('全局参数「目标 ROI」必须大于 0');
    }
  }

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

  const rules = ruleSet?.rules || [];
  const cleanBlacklistVids = parseBlacklistVids(ruleSet?.pullback_blacklist_vids);
  const normalizedRules = [];

  rules.forEach((r, rIdx) => {
    const labelPrefix = r.action === 'pullback' ? '拉回策略' : '排除策略';
    if (!r.name?.trim()) {
      errors.push(`有未填写名称的${labelPrefix}`);
    }
    const conds = r.conditions || [];
    if (conds.length === 0) {
      errors.push(`${labelPrefix}「${r.name || '未命名'}」至少需要 1 个判定条件`);
    }
    const cleanConds = conds.map((c, cIdx) => {
      const meta = getMetricMeta(c.metric);
      if (meta.kind === 'enum') {
        const enumVal = String(c.value || '').trim();
        if (!enumVal) {
          errors.push(`${labelPrefix}「${r.name || '未命名'}」条件 ${cIdx + 1} 请选择视频类型`);
        }
        return {
          metric: c.metric,
          op: c.op === '!=' ? '!=' : '==',
          value_type: 'enum',
          value: enumVal || 'self_produced',
        };
      }

      if (c.value_type === 'formula_ratio') {
        const rawPct = Number(c.ratio);
        if (!Number.isFinite(rawPct) || rawPct <= 0 || rawPct > 500) {
          errors.push(`${labelPrefix}「${r.name || '未命名'}」条件 ${cIdx + 1} 的目标CPA百分比必须在 1%–500% 之间`);
        }
        const ratioDecimal = Math.round((rawPct / 100) * 10000) / 10000;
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
        if (!Number.isFinite(off)) {
          errors.push(`${labelPrefix}「${r.name || '未命名'}」条件 ${cIdx + 1} 的偏移量必须是有效数字`);
        }
        return {
          metric: c.metric,
          op: c.op,
          value_type: 'formula_offset',
          base_metric: c.base_metric || 'target_cpa',
          offset: off,
        };
      }

      const val = Number(c.value);
      if (!Number.isFinite(val) || val < 0) {
        errors.push(`${labelPrefix}「${r.name || '未命名'}」条件 ${cIdx + 1} 的阈值必须为非负数字`);
      }
      return {
        metric: c.metric,
        op: c.op,
        value_type: 'constant',
        value: val,
      };
    });

    normalizedRules.push({
      rule_code: (r.rule_code || `strategy_${rIdx + 1}`).trim(),
      name: (r.name || '').trim(),
      action: r.action === 'pullback' ? 'pullback' : 'exclude',
      enabled: r.enabled !== false,
      logic: 'AND',
      conditions: cleanConds,
    });
  });

  const derivedCat = deriveCategory(normalizedRules, cleanBlacklistVids);

  return {
    valid: errors.length === 0,
    errors,
    normalized: {
      schema_version: '1.2.0',
      rule_set_id: ruleSet.rule_set_id || '',
      rule_set_name: (ruleSet.name || '').trim(),
      category: derivedCat,
      global_params: {
        target_roi: roi,
        target_cpa_basis: gp.target_cpa_basis || 'shop_7d_full_day_aov',
        daily_exclude_limit: limit,
      },
      pullback_blacklist_vids: cleanBlacklistVids,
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
    schema_version: '1.2.0',
    rule_set_id: fallbackId,
    rule_set_name: fallbackName,
    category: fallbackCategory,
    global_params: {
      target_roi: null,
      target_cpa_basis: 'shop_7d_full_day_aov',
      daily_exclude_limit: null,
    },
    pullback_blacklist_vids: [],
    rules: [],
  };
  if (!rawJson || typeof rawJson !== 'string') return empty;
  try {
    const parsed = JSON.parse(rawJson);
    const pgp = parsed.global_params || {};
    return {
      ...empty,
      ...parsed,
      global_params: {
        target_roi: pgp.target_roi ?? null,
        target_cpa_basis: pgp.target_cpa_basis || 'shop_7d_full_day_aov',
        daily_exclude_limit: pgp.daily_exclude_limit ?? null,
      },
      pullback_blacklist_vids: parseBlacklistVids(parsed.pullback_blacklist_vids),
      rules: (parsed.rules || []).map((r) => ({
        ...r,
        id: uid('sitem'),
        action: r.action === 'pullback' ? 'pullback' : 'exclude',
        conditions: (r.conditions || []).map((c) => {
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
            value: c.value ?? (meta.kind === 'enum' ? 'self_produced' : 0),
            base_metric: c.base_metric || 'target_cpa',
            offset: c.offset ?? 0,
            ratio: uiRatio,
          };
        }),
      })),
    };
  } catch {
    return empty;
  }
}

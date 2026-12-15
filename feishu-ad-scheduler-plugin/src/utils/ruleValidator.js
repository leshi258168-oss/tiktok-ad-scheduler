import { uid } from './scheduleValidator.js';

export const RULE_CATEGORIES = [
  { value: 'exclude', label: '排除规则' },
  { value: 'pullback', label: '拉回规则（预留）' },
  { value: 'composite', label: '综合策略' },
];

export const RULE_ACTIONS = [
  { value: 'exclude', label: '立即排除' },
  { value: 'pullback', label: '自动拉回（预留）' },
];

export const RULE_METRICS = [
  { value: 'online_hours', label: '上架时长 (小时)', unit: 'h' },
  { value: 'cost', label: '消耗成本 ($)', unit: '$' },
  { value: 'orders', label: '订单数', unit: '单' },
  { value: 'cpa', label: 'CPA ($)', unit: '$' },
];

export const RULE_OPERATORS = [
  { value: '<=', label: '≤' },
  { value: '<', label: '<' },
  { value: '>=', label: '≥' },
  { value: '>', label: '>' },
  { value: '==', label: '=' },
];

export const FORMULA_BASES = [
  { value: 'target_cpa', label: '目标CPA' },
];

export function getMetricMeta(metric) {
  return RULE_METRICS.find((m) => m.value === metric) || { value: metric, label: metric, unit: '' };
}

export function getOpLabel(op) {
  return RULE_OPERATORS.find((o) => o.value === op)?.label || op;
}

export function getCategoryLabel(cat) {
  return RULE_CATEGORIES.find((c) => c.value === cat)?.label || cat || '排除规则';
}

export function makeEmptyCondition() {
  return {
    id: uid('cond'),
    metric: 'cost',
    op: '>=',
    value_type: 'constant',
    value: 10,
    base_metric: 'target_cpa',
    offset: 0,
  };
}

export function makeEmptyRuleItem() {
  return {
    id: uid('ritem'),
    rule_code: `rule_${Math.random().toString(36).slice(2, 6)}`,
    name: '',
    action: 'exclude',
    enabled: true,
    logic: 'AND',
    conditions: [makeEmptyCondition()],
  };
}

export function makeGmvMaxTemplate() {
  return {
    name: 'GMV Max-美国排除策略 v3.2',
    category: 'exclude',
    enabled: true,
    global_params: {
      target_roi: 8.2,
      target_cpa_basis: 'shop_7d_full_day_aov',
      daily_exclude_limit: 100,
      verify_delay_seconds: 2,
    },
    rules: [
      {
        id: uid('ritem'),
        rule_code: 'new_zero_order_burn',
        name: '新素材空烧',
        action: 'exclude',
        enabled: true,
        logic: 'AND',
        conditions: [
          { id: uid('c'), metric: 'online_hours', op: '<=', value_type: 'constant', value: 72, base_metric: 'target_cpa', offset: 0 },
          { id: uid('c'), metric: 'cost', op: '>=', value_type: 'constant', value: 18, base_metric: 'target_cpa', offset: 0 },
          { id: uid('c'), metric: 'orders', op: '==', value_type: 'constant', value: 0, base_metric: 'target_cpa', offset: 0 },
        ],
      },
      {
        id: uid('ritem'),
        rule_code: 'old_zero_order_burn',
        name: '老素材空烧',
        action: 'exclude',
        enabled: true,
        logic: 'AND',
        conditions: [
          { id: uid('c'), metric: 'online_hours', op: '>', value_type: 'constant', value: 72, base_metric: 'target_cpa', offset: 0 },
          { id: uid('c'), metric: 'cost', op: '>=', value_type: 'constant', value: 9, base_metric: 'target_cpa', offset: 0 },
          { id: uid('c'), metric: 'orders', op: '==', value_type: 'constant', value: 0, base_metric: 'target_cpa', offset: 0 },
        ],
      },
      {
        id: uid('ritem'),
        rule_code: 'new_cpa_over_target',
        name: '新素材CPA超目标',
        action: 'exclude',
        enabled: true,
        logic: 'AND',
        conditions: [
          { id: uid('c'), metric: 'online_hours', op: '<=', value_type: 'constant', value: 72, base_metric: 'target_cpa', offset: 0 },
          { id: uid('c'), metric: 'orders', op: '>=', value_type: 'constant', value: 1, base_metric: 'target_cpa', offset: 0 },
          { id: uid('c'), metric: 'cpa', op: '>=', value_type: 'formula', value: 0, base_metric: 'target_cpa', offset: 2 },
        ],
      },
      {
        id: uid('ritem'),
        rule_code: 'old_cpa_over_target',
        name: '老素材CPA超目标',
        action: 'exclude',
        enabled: true,
        logic: 'AND',
        conditions: [
          { id: uid('c'), metric: 'online_hours', op: '>', value_type: 'constant', value: 72, base_metric: 'target_cpa', offset: 0 },
          { id: uid('c'), metric: 'orders', op: '>=', value_type: 'constant', value: 1, base_metric: 'target_cpa', offset: 0 },
          { id: uid('c'), metric: 'cpa', op: '>=', value_type: 'formula', value: 0, base_metric: 'target_cpa', offset: 1 },
        ],
      },
    ],
  };
}

export function formatConditionText(cond) {
  const m = getMetricMeta(cond.metric);
  const op = getOpLabel(cond.op);
  const shortName = m.label.split(' ')[0];
  if (cond.value_type === 'formula') {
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
  const head = `ROI:${gp.target_roi ?? '-'} · 上限:${gp.daily_exclude_limit ?? '-'}/日`;
  const rulesPart = (config.rules || [])
    .filter((r) => r.enabled !== false)
    .map((r) => `${r.name || '未命名'}(${(r.conditions || []).map(formatConditionText).join(', ')})`)
    .join(' | ');
  return rulesPart ? `${head} | ${rulesPart}` : head;
}

export function validateRuleSet(ruleSet) {
  const errors = [];
  if (!ruleSet?.name?.trim()) {
    errors.push('请填写规则策略名称');
  }
  const gp = ruleSet?.global_params || {};
  const roi = Number(gp.target_roi);
  const limit = Number(gp.daily_exclude_limit);
  const delay = Number(gp.verify_delay_seconds ?? 2);
  if (!Number.isFinite(roi) || roi <= 0) {
    errors.push('全局参数「目标 ROI」必须大于 0');
  }
  if (!Number.isFinite(limit) || limit < 1 || !Number.isInteger(limit)) {
    errors.push('全局参数「每日排除上限」必须为正整数');
  }
  if (!Number.isFinite(delay) || delay < 0) {
    errors.push('全局参数「执行后验证秒数」不能为负数');
  }

  const rules = ruleSet?.rules || [];
  if (rules.length === 0) {
    errors.push('请至少添加 1 条执行规则');
  }

  const normalizedRules = [];
  rules.forEach((r, rIdx) => {
    if (!r.name?.trim()) {
      errors.push(`第 ${rIdx + 1} 条规则名称不能为空`);
    }
    const conds = r.conditions || [];
    if (conds.length === 0) {
      errors.push(`规则「${r.name || rIdx + 1}」至少需要 1 个触发条件`);
    }
    const cleanConds = conds.map((c, cIdx) => {
      if (c.value_type === 'formula') {
        const off = Number(c.offset);
        if (!Number.isFinite(off)) {
          errors.push(`规则「${r.name || rIdx + 1}」条件 ${cIdx + 1} 的偏移量必须是有效数字`);
        }
        return {
          metric: c.metric,
          op: c.op,
          value_type: 'formula',
          base_metric: c.base_metric || 'target_cpa',
          offset: off,
        };
      } else {
        const val = Number(c.value);
        if (!Number.isFinite(val) || val < 0) {
          errors.push(`规则「${r.name || rIdx + 1}」条件 ${cIdx + 1} 的阈值必须为非负数字`);
        }
        return {
          metric: c.metric,
          op: c.op,
          value_type: 'constant',
          value: val,
        };
      }
    });

    normalizedRules.push({
      rule_code: (r.rule_code || `rule_${rIdx + 1}`).trim(),
      name: (r.name || '').trim(),
      action: r.action || 'exclude',
      enabled: r.enabled !== false,
      logic: 'AND',
      conditions: cleanConds,
    });
  });

  return {
    valid: errors.length === 0,
    errors,
    normalized: {
      schema_version: '1.0.0',
      rule_set_id: ruleSet.rule_set_id || '',
      rule_set_name: (ruleSet.name || '').trim(),
      category: ruleSet.category || 'exclude',
      global_params: {
        target_roi: roi,
        target_cpa_basis: gp.target_cpa_basis || 'shop_7d_full_day_aov',
        daily_exclude_limit: limit,
        verify_delay_seconds: delay,
      },
      rules: normalizedRules,
    },
  };
}

export function safeParseRuleConfigJson(rawJson, fallbackName = '', fallbackCategory = 'exclude', fallbackId = '') {
  const empty = {
    schema_version: '1.0.0',
    rule_set_id: fallbackId,
    rule_set_name: fallbackName,
    category: fallbackCategory,
    global_params: {
      target_roi: 8.2,
      target_cpa_basis: 'shop_7d_full_day_aov',
      daily_exclude_limit: 100,
      verify_delay_seconds: 2,
    },
    rules: [],
  };
  if (!rawJson || typeof rawJson !== 'string') return empty;
  try {
    const parsed = JSON.parse(rawJson);
    return {
      ...empty,
      ...parsed,
      global_params: { ...empty.global_params, ...(parsed.global_params || {}) },
      rules: (parsed.rules || []).map((r) => ({
        ...r,
        id: uid('ritem'),
        conditions: (r.conditions || []).map((c) => ({
          ...c,
          id: uid('cond'),
          value: c.value ?? 0,
          base_metric: c.base_metric || 'target_cpa',
          offset: c.offset ?? 0,
        })),
      })),
    };
  } catch {
    return empty;
  }
}

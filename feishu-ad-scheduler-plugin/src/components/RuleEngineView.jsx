import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Ban,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Clock,
  Copy,
  Database,
  Edit3,
  Flame,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  ShieldAlert,
  Sliders,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  BOOST_SCHEDULE_MODES,
  ENUM_OPERATORS,
  formatConditionText,
  getBoostScheduleLabel,
  getCategoryLabel,
  getMetricMeta,
  getRestoreModeShortLabel,
  makeDefaultBoostConfig,
  makeDefaultBoostStartRules,
  makeDefaultBoostStopRules,
  makeDefaultModuleSwitches,
  makeDefaultNextDayRestore,
  makeEmptyCondition,
  makeEmptyRuleItem,
  makeGmvMaxTemplate,
  NEXT_DAY_RESTORE_MODES,
  parseBlacklistVids,
  resolveModuleSwitches,
  RULE_METRICS,
  RULE_OPERATORS,
  validateRuleSet,
  VIDEO_TYPE_OPTIONS,
} from '../utils/ruleValidator.js';
import { RULE_TABLE_COLUMNS } from '../services/bitableService.js';

function formatCompactUpdatedAt(str) {
  const s = String(str || '').trim();
  if (!s) return '—';
  // 2026-12-24 17:50:12 -> 12-24 17:50
  const m = s.match(/^\d{4}-(\d{2}-\d{2})\s+(\d{2}:\d{2})/);
  return m ? `${m[1]} ${m[2]}` : s;
}

export default function RuleEngineView({
  rules = [],
  tasks = [],
  isAdmin = false,
  missingRuleColumns = [],
  hasRuleTable = true,
  loading = false,
  saving = false,
  onInitRuleTable,
  onSaveRule,
  onToggleRule,
  onDeleteRule,
  onQuickRenameRule,
  onQuickToggleRuleSwitch,
}) {
  const [subView, setSubView] = useState('list'); // list | form
  const [searchText, setSearchText] = useState('');
  const [renamingId, setRenamingId] = useState(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [renamingBusy, setRenamingBusy] = useState(false);
  const [togglingPillKey, setTogglingPillKey] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [ruleSetId, setRuleSetId] = useState('');
  const [name, setName] = useState('');
  const [enabled, setEnabled] = useState(true);
  const [globalParams, setGlobalParams] = useState({
    target_roi: '',
    target_cpa_basis: 'shop_7d_full_day_aov',
    daily_exclude_limit: '',
  });
  const [excludeItems, setExcludeItems] = useState([]);
  const [pullbackItems, setPullbackItems] = useState([]);
  const [blacklistVids, setBlacklistVids] = useState([]);
  const [vidDraft, setVidDraft] = useState('');
  const [nextDayRestore, setNextDayRestore] = useState(() => makeDefaultNextDayRestore(false));
  const [boostConfig, setBoostConfig] = useState(() => makeDefaultBoostConfig(false));
  const [boostStartItems, setBoostStartItems] = useState(() => makeDefaultBoostStartRules());
  const [boostStopItems, setBoostStopItems] = useState(() => makeDefaultBoostStopRules());
  const [moduleSwitches, setModuleSwitches] = useState(() => makeDefaultModuleSwitches());
  const [expandedStrategyMap, setExpandedStrategyMap] = useState({});
  const [expandedSubRuleMap, setExpandedSubRuleMap] = useState({});

  const updateModuleSwitch = (key, checked) => {
    const val = Boolean(checked);
    setModuleSwitches((prev) => {
      const next = { ...prev, [key]: val };
      if (key === 'next_day_restore_enabled') {
        setNextDayRestore((p) => ({ ...p, enabled: val }));
      } else if (key === 'boost_start_enabled' || key === 'boost_stop_enabled') {
        setBoostConfig((p) => ({
          ...p,
          start_enabled: next.boost_start_enabled,
          stop_enabled: next.boost_stop_enabled,
          enabled: next.boost_start_enabled || next.boost_stop_enabled,
        }));
      }
      return next;
    });
  };

  const toggleStrategyExpand = (id) => {
    setExpandedStrategyMap((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleSubRuleExpand = (id) => {
    setExpandedSubRuleMap((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const filteredRules = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) return rules;
    return rules.filter((r) => (r.name || '').toLowerCase().includes(q));
  }, [rules, searchText]);

  const allStrategiesExpanded = useMemo(
    () => filteredRules.length > 0 && filteredRules.every((r) => Boolean(expandedStrategyMap[r.id])),
    [filteredRules, expandedStrategyMap]
  );

  const handleToggleExpandAll = () => {
    if (allStrategiesExpanded) {
      setExpandedStrategyMap({});
    } else {
      const next = {};
      filteredRules.forEach((r) => {
        next[r.id] = true;
      });
      setExpandedStrategyMap(next);
    }
  };

  const startInlineRename = (rec, e) => {
    e.stopPropagation();
    if (!isAdmin) return;
    setRenamingId(rec.id);
    setRenameDraft(rec.name || '');
  };

  const cancelInlineRename = (e) => {
    if (e) e.stopPropagation();
    setRenamingId(null);
    setRenameDraft('');
  };

  const submitInlineRename = async (rec, e) => {
    if (e) e.stopPropagation();
    const clean = renameDraft.trim();
    if (!clean || clean === rec.name) {
      setRenamingId(null);
      setRenameDraft('');
      return;
    }
    if (!onQuickRenameRule) return;
    setRenamingBusy(true);
    try {
      const ok = await onQuickRenameRule(rec, clean);
      if (ok) {
        setRenamingId(null);
        setRenameDraft('');
      }
    } finally {
      setRenamingBusy(false);
    }
  };

  const handlePillClick = async (rec, switchKey, e) => {
    e.stopPropagation();
    if (!onQuickToggleRuleSwitch) return;
    const busyKey = `${rec.id}:${switchKey}`;
    if (togglingPillKey) return;
    setTogglingPillKey(busyKey);
    try {
      await onQuickToggleRuleSwitch(rec, switchKey);
    } finally {
      setTogglingPillKey('');
    }
  };

  const usageCountMap = useMemo(() => {
    const map = {};
    tasks.forEach((t) => {
      if (t.rule_set_id) {
        map[t.rule_set_id] = (map[t.rule_set_id] || 0) + 1;
      }
    });
    return map;
  }, [tasks]);

  const combinedRules = useMemo(
    () => [
      ...excludeItems.map((r) => ({ ...r, action: 'exclude' })),
      ...pullbackItems.map((r) => ({ ...r, action: 'pullback' })),
    ],
    [excludeItems, pullbackItems]
  );

  const fullBoostConfig = useMemo(
    () => ({
      ...boostConfig,
      enabled: Boolean(moduleSwitches.boost_start_enabled || moduleSwitches.boost_stop_enabled),
      start_enabled: Boolean(moduleSwitches.boost_start_enabled),
      stop_enabled: Boolean(moduleSwitches.boost_stop_enabled),
      start_rules: boostStartItems.map((r) => ({ ...r, action: 'boost_start' })),
      stop_rules: boostStopItems.map((r) => ({ ...r, action: 'boost_stop' })),
    }),
    [boostConfig, boostStartItems, boostStopItems, moduleSwitches]
  );

  const validation = useMemo(
    () =>
      validateRuleSet({
        rule_set_id: ruleSetId,
        name,
        module_switches: moduleSwitches,
        global_params: globalParams,
        pullback_blacklist_vids: blacklistVids,
        next_day_restore: { ...nextDayRestore, enabled: Boolean(moduleSwitches.next_day_restore_enabled) },
        boost_config: fullBoostConfig,
        rules: combinedRules,
      }),
    [ruleSetId, name, moduleSwitches, globalParams, blacklistVids, nextDayRestore, fullBoostConfig, combinedRules]
  );

  const openCreate = (useTemplate = false) => {
    setEditingId(null);
    setRuleSetId('');
    setVidDraft('');
    setExpandedSubRuleMap({});
    if (useTemplate) {
      const tpl = makeGmvMaxTemplate();
      setName(tpl.name);
      setEnabled(true);
      setGlobalParams({
        target_roi: '',
        target_cpa_basis: tpl.global_params.target_cpa_basis || 'shop_7d_full_day_aov',
        daily_exclude_limit: tpl.global_params.daily_exclude_limit ?? '',
      });
      setBlacklistVids(tpl.pullback_blacklist_vids || []);
      setNextDayRestore(tpl.next_day_restore || makeDefaultNextDayRestore(true));
      const tplBoost = tpl.boost_config || makeDefaultBoostConfig(false);
      setBoostConfig(tplBoost);
      setBoostStartItems(tplBoost.start_rules || makeDefaultBoostStartRules());
      setBoostStopItems(tplBoost.stop_rules || makeDefaultBoostStopRules());
      setModuleSwitches(resolveModuleSwitches(tpl));
      setExcludeItems(tpl.rules.filter((r) => r.action !== 'pullback'));
      setPullbackItems(tpl.rules.filter((r) => r.action === 'pullback'));
    } else {
      setName('');
      setEnabled(true);
      setGlobalParams({
        target_roi: '',
        target_cpa_basis: 'shop_7d_full_day_aov',
        daily_exclude_limit: '',
      });
      setBlacklistVids([]);
      setNextDayRestore(makeDefaultNextDayRestore(false));
      const defBoost = makeDefaultBoostConfig(false);
      setBoostConfig(defBoost);
      setBoostStartItems(defBoost.start_rules);
      setBoostStopItems(defBoost.stop_rules);
      setModuleSwitches(makeDefaultModuleSwitches());
      setExcludeItems([]);
      setPullbackItems([]);
    }
    setSubView('form');
  };

  const openEdit = (rec, asCopy = false) => {
    setEditingId(asCopy ? null : rec.id);
    setRuleSetId(asCopy ? '' : rec.rule_set_id);
    setName(asCopy ? `${rec.name} - 副本` : rec.name);
    setEnabled(rec.enabled ?? true);
    setExpandedSubRuleMap({});
    const cfg = rec.config || {};
    const sw = resolveModuleSwitches(cfg);
    setModuleSwitches(sw);
    const gp = cfg.global_params || {};
    setGlobalParams({
      target_roi: '',
      target_cpa_basis: gp.target_cpa_basis || 'shop_7d_full_day_aov',
      daily_exclude_limit: gp.daily_exclude_limit ?? '',
    });
    setBlacklistVids(parseBlacklistVids(cfg.pullback_blacklist_vids));
    const ndr = cfg.next_day_restore || makeDefaultNextDayRestore(false);
    const nonSelfMode = ndr.non_self_produced_mode || ndr.creator_mode || ndr.other_mode || 'orders_only';
    setNextDayRestore({
      enabled: sw.next_day_restore_enabled,
      restore_hour_la: ndr.restore_hour_la ?? 2,
      restore_minute_la: ndr.restore_minute_la ?? 0,
      self_produced_mode: ndr.self_produced_mode || 'all',
      non_self_produced_mode: nonSelfMode,
      creator_mode: nonSelfMode,
      other_mode: nonSelfMode,
      max_consecutive_exclude_days:
        ndr.max_consecutive_exclude_days === null || ndr.max_consecutive_exclude_days === undefined
          ? ''
          : ndr.max_consecutive_exclude_days,
    });
    const bc = cfg.boost_config || makeDefaultBoostConfig(false);
    setBoostConfig({
      enabled: sw.boost_start_enabled || sw.boost_stop_enabled,
      start_enabled: sw.boost_start_enabled,
      stop_enabled: sw.boost_stop_enabled,
      daily_budget_usd: bc.daily_budget_usd ?? 10,
      schedule_mode: bc.schedule_mode || 'today_2222',
      duration_hours: bc.duration_hours ?? 12,
      next_day_end_hour_la: bc.next_day_end_hour_la ?? 23,
      next_day_end_minute_la: bc.next_day_end_minute_la ?? 59,
      timezone: 'America/Los_Angeles',
      max_concurrent_videos:
        bc.max_concurrent_videos === null || bc.max_concurrent_videos === undefined
          ? ''
          : bc.max_concurrent_videos,
      allow_reboost_same_day: Boolean(bc.allow_reboost_same_day),
      stop_scope: 'all_active',
    });
    setBoostStartItems(
      Array.isArray(bc.start_rules)
        ? bc.start_rules.map((r) => ({ ...r, action: 'boost_start' }))
        : makeDefaultBoostStartRules()
    );
    setBoostStopItems(
      Array.isArray(bc.stop_rules)
        ? bc.stop_rules.map((r) => ({ ...r, action: 'boost_stop' }))
        : makeDefaultBoostStopRules()
    );
    setVidDraft('');
    const all = cfg.rules || [];
    setExcludeItems(all.filter((r) => r.action !== 'pullback').map((r) => ({ ...r, action: 'exclude' })));
    setPullbackItems(all.filter((r) => r.action === 'pullback').map((r) => ({ ...r, action: 'pullback' })));
    setSubView('form');
  };

  const makeSectionHandlers = (setter, action) => ({
    addItem: () => {
      const newItem = makeEmptyRuleItem(action);
      setter((prev) => [...prev, newItem]);
      setExpandedSubRuleMap((prev) => ({ ...prev, [newItem.id]: true }));
    },
    updateItem: (id, patch) =>
      setter((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r))),
    removeItem: (id) => {
      setter((prev) => prev.filter((r) => r.id !== id));
      setExpandedSubRuleMap((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    },
    addCondition: (ruleId) =>
      setter((prev) =>
        prev.map((r) =>
          r.id === ruleId ? { ...r, conditions: [...r.conditions, makeEmptyCondition(action)] } : r
        )
      ),
    updateCondition: (ruleId, condId, patch) =>
      setter((prev) =>
        prev.map((r) =>
          r.id === ruleId
            ? {
                ...r,
                conditions: r.conditions.map((c) => {
                  if (c.id !== condId) return c;
                  const next = { ...c, ...patch };
                  if (patch.metric && patch.metric !== c.metric) {
                    const meta = getMetricMeta(patch.metric);
                    if (meta.kind === 'enum') {
                      next.op = '==';
                      next.value_type = 'enum';
                      next.value = 'self_produced';
                    } else if (c.value_type === 'enum') {
                      next.op = '>=';
                      next.value_type = 'constant';
                      next.value = 0;
                    }
                  }
                  return next;
                }),
              }
            : r
        )
      ),
    removeCondition: (ruleId, condId) =>
      setter((prev) =>
        prev.map((r) =>
          r.id === ruleId
            ? { ...r, conditions: r.conditions.filter((c) => c.id !== condId) }
            : r
        )
      ),
  });

  const excludeOps = makeSectionHandlers(setExcludeItems, 'exclude');
  const pullbackOps = makeSectionHandlers(setPullbackItems, 'pullback');
  const boostStartOps = makeSectionHandlers(setBoostStartItems, 'boost_start');
  const boostStopOps = makeSectionHandlers(setBoostStopItems, 'boost_stop');

  const handleAddBlacklistVids = () => {
    const incoming = parseBlacklistVids(vidDraft);
    if (incoming.length === 0) return;
    setBlacklistVids((prev) => Array.from(new Set([...prev, ...incoming])));
    setVidDraft('');
  };

  const handleRemoveVid = (vid) => {
    setBlacklistVids((prev) => prev.filter((v) => v !== vid));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    let finalVids = blacklistVids;
    if (vidDraft.trim()) {
      finalVids = Array.from(new Set([...blacklistVids, ...parseBlacklistVids(vidDraft)]));
      setBlacklistVids(finalVids);
      setVidDraft('');
    }
    const check = validateRuleSet({
      rule_set_id: ruleSetId,
      name,
      module_switches: moduleSwitches,
      global_params: globalParams,
      pullback_blacklist_vids: finalVids,
      next_day_restore: { ...nextDayRestore, enabled: Boolean(moduleSwitches.next_day_restore_enabled) },
      boost_config: fullBoostConfig,
      rules: combinedRules,
    });
    if (!check.valid) return;
    const ok = await onSaveRule({
      id: editingId,
      rule_set_id: ruleSetId,
      enabled,
      normalized: check.normalized,
    });
    if (ok) setSubView('list');
  };

  const handleDeleteClick = (rec) => {
    const usedBy = usageCountMap[rec.rule_set_id] || 0;
    const warnMsg =
      usedBy > 0
        ? `警告：当前有 ${usedBy} 条定时编排任务正在关联「${rec.name}」！删除后这些任务将失去关联策略，仍要删除吗？`
        : `确认删除策略「${rec.name}」？`;
    if (!window.confirm(warnMsg)) return;
    onDeleteRule(rec);
  };

  const renderConditionRows = (rule, ops) => (
    <div className="conds-list">
      {rule.conditions.map((cond) => {
        const meta = getMetricMeta(cond.metric);
        const isEnum = meta.kind === 'enum';
        return (
          <div key={cond.id} className="cond-row">
            <select
              className="cond-sel"
              value={cond.metric}
              onChange={(e) => ops.updateCondition(rule.id, cond.id, { metric: e.target.value })}
            >
              {RULE_METRICS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>

            <select
              className="cond-op"
              value={cond.op}
              onChange={(e) => ops.updateCondition(rule.id, cond.id, { op: e.target.value })}
            >
              {(isEnum ? ENUM_OPERATORS : RULE_OPERATORS).map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>

            {isEnum ? (
              <select
                className="cond-enum-val"
                value={cond.value || 'self_produced'}
                onChange={(e) =>
                  ops.updateCondition(rule.id, cond.id, {
                    value_type: 'enum',
                    value: e.target.value,
                  })
                }
              >
                {VIDEO_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            ) : (
              <>
                <select
                  className="cond-type"
                  value={cond.value_type === 'formula' ? 'formula_offset' : cond.value_type}
                  onChange={(e) =>
                    ops.updateCondition(rule.id, cond.id, { value_type: e.target.value })
                  }
                >
                  <option value="constant">固定值</option>
                  <option value="formula_offset">目标CPA +$</option>
                  <option value="formula_ratio">目标CPA ×%</option>
                </select>

                {cond.value_type === 'formula_ratio' ? (
                  <div className="cond-val-unit">
                    <input
                      type="number"
                      step="1"
                      min="1"
                      max="500"
                      className="cond-val mono-num"
                      value={cond.ratio ?? 80}
                      placeholder="80"
                      onChange={(e) =>
                        ops.updateCondition(rule.id, cond.id, { ratio: e.target.value })
                      }
                    />
                    <span className="unit-suffix">%</span>
                  </div>
                ) : cond.value_type === 'formula_offset' || cond.value_type === 'formula' ? (
                  <input
                    type="number"
                    step="0.5"
                    className="cond-val mono-num"
                    value={cond.offset}
                    placeholder="+$偏移"
                    onChange={(e) =>
                      ops.updateCondition(rule.id, cond.id, { offset: e.target.value })
                    }
                  />
                ) : (
                  <input
                    type="number"
                    step="0.5"
                    className="cond-val mono-num"
                    value={cond.value}
                    placeholder="数值"
                    onChange={(e) =>
                      ops.updateCondition(rule.id, cond.id, { value: e.target.value })
                    }
                  />
                )}
              </>
            )}

            {rule.conditions.length > 1 && (
              <button
                type="button"
                className="cond-del"
                onClick={() => ops.removeCondition(rule.id, cond.id)}
              >
                <Trash2 size={13} />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );

  if (!hasRuleTable || missingRuleColumns.length > 0) {
    return (
      <main className="main-content">
        <div className="init-card">
          <div className="init-icon">
            <Database size={22} />
          </div>
          <h2>初始化「执行策略」数据表</h2>
          <p className="muted">
            将自动在飞书策略表中补齐以下标准列（兼容已有「策略引擎 / 规则引擎」表），供所有定时任务直接关联复用：
          </p>
          <div className="col-tags">
            {RULE_TABLE_COLUMNS.map((c) => (
              <span key={c.key} className="col-tag is-missing">
                {c.name}
              </span>
            ))}
          </div>
          <button
            type="button"
            className="btn-primary full-width"
            onClick={onInitRuleTable}
            disabled={saving}
          >
            {saving ? '正在初始化...' : '一键初始化执行策略表'}
          </button>
        </div>
      </main>
    );
  }

  if (subView === 'list') {
    return (
      <main className="main-content">
        <div className="stats-strip">
          <div className="stat-item">
            <span className="stat-label">策略总数</span>
            <strong className="stat-val">{rules.length}</strong>
          </div>
          <div className="stat-divider" />
          <div className="stat-item">
            <span className="stat-label">启用中</span>
            <strong className="stat-val is-active">
              {rules.filter((r) => r.enabled).length}
            </strong>
          </div>
          <div className="stat-spacer" />
          {filteredRules.length > 0 && (
            <button
              type="button"
              className="btn-secondary sm"
              onClick={handleToggleExpandAll}
              title={allStrategiesExpanded ? '收起全部策略' : '展开全部策略'}
            >
              {allStrategiesExpanded ? <ChevronsDownUp size={13} /> : <ChevronsUpDown size={13} />}
              {allStrategiesExpanded ? '收起' : '展开'}
            </button>
          )}
          <button type="button" className="btn-secondary sm" onClick={() => openCreate(true)}>
            <Sparkles size={13} /> GMV完整模板
          </button>
          <button type="button" className="btn-primary" onClick={() => openCreate(false)}>
            <Plus size={15} /> 新建策略
          </button>
        </div>

        {rules.length > 0 && (
          <section className="filter-panel">
            <div className="search-box">
              <Search size={14} />
              <input
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="检索策略名称..."
              />
              {searchText && (
                <button type="button" className="clear-x" onClick={() => setSearchText('')}>
                  <X size={13} />
                </button>
              )}
            </div>
          </section>
        )}

        {loading ? (
          <div className="empty-box">正在同步执行策略数据...</div>
        ) : filteredRules.length === 0 ? (
          <div className="empty-box">
            <div className="empty-icon">
              <Sliders size={22} />
            </div>
            <p>{searchText.trim() ? '没有匹配的策略名称' : '还没有配置任何执行策略'}</p>
            <div className="empty-btn-row">
              {searchText.trim() ? (
                <button type="button" className="btn-secondary" onClick={() => setSearchText('')}>
                  清空搜索
                </button>
              ) : (
                <>
                  <button type="button" className="btn-primary" onClick={() => openCreate(true)}>
                    <Sparkles size={14} /> 一键导入 GMV Max v3.2 完整策略
                  </button>
                  <button type="button" className="btn-secondary" onClick={() => openCreate(false)}>
                    从空白新建
                  </button>
                </>
              )}
            </div>
          </div>
        ) : (
          <div className="task-list">
            {filteredRules.map((rec) => {
              const gp = rec.config?.global_params || {};
              const ndr = rec.config?.next_day_restore || {};
              const bc = rec.config?.boost_config || {};
              const sw = resolveModuleSwitches(rec.config || {});
              const usedBy = usageCountMap[rec.rule_set_id] || 0;
              const blCount = (rec.config?.pullback_blacklist_vids || []).length;
              const allItems = rec.config?.rules || [];
              const exItems = allItems.filter((r) => r.action !== 'pullback');
              const pbItems = allItems.filter((r) => r.action === 'pullback');
              const bStartItems = bc.start_rules || [];
              const bStopItems = bc.stop_rules || [];
              const isExpanded = Boolean(expandedStrategyMap[rec.id]);
              const isRenaming = renamingId === rec.id;
              const miniBadges = [
                { key: 'exclude_enabled', label: '排', fullName: '排除', on: sw.exclude_enabled, cls: 'is-exclude' },
                { key: 'pullback_enabled', label: '加', fullName: '盘中加入', on: sw.pullback_enabled, cls: 'is-pullback' },
                { key: 'next_day_restore_enabled', label: '次', fullName: '次日拉回', on: sw.next_day_restore_enabled, cls: 'is-restore' },
                { key: 'boost_start_enabled', label: '热', fullName: '开启加热', on: sw.boost_start_enabled, cls: 'is-boost-start' },
                { key: 'boost_stop_enabled', label: '停', fullName: '停止加热', on: sw.boost_stop_enabled, cls: 'is-boost-stop' },
              ];

              return (
                <article
                  key={rec.id}
                  className={`task-card strategy-card ${!rec.enabled ? 'is-disabled' : ''} ${
                    isExpanded ? 'is-expanded' : 'is-collapsed'
                  }`}
                >
                  <div className="task-accent is-rule" />
                  <div className="task-body strategy-card-body">
                    <div
                      className="strategy-collapse-head"
                      onClick={() => {
                        if (!isRenaming) toggleStrategyExpand(rec.id);
                      }}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (!isRenaming && (e.key === 'Enter' || e.key === ' ')) {
                          e.preventDefault();
                          toggleStrategyExpand(rec.id);
                        }
                      }}
                    >
                      <span className="collapse-chevron">
                        {isExpanded ? <ChevronDown size={17} /> : <ChevronRight size={17} />}
                      </span>

                      {isRenaming ? (
                        <div className="inline-rename-wrap" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="text"
                            className="inline-rename-input"
                            value={renameDraft}
                            autoFocus
                            disabled={renamingBusy}
                            onChange={(e) => setRenameDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                submitInlineRename(rec, e);
                              } else if (e.key === 'Escape') {
                                cancelInlineRename(e);
                              }
                            }}
                          />
                          <button
                            type="button"
                            className="inline-rename-btn is-save"
                            title="保存名称"
                            disabled={renamingBusy}
                            onClick={(e) => submitInlineRename(rec, e)}
                          >
                            <Check size={13} />
                          </button>
                          <button
                            type="button"
                            className="inline-rename-btn"
                            title="取消"
                            disabled={renamingBusy}
                            onClick={cancelInlineRename}
                          >
                            <X size={13} />
                          </button>
                        </div>
                      ) : (
                        <div className="strategy-title-group">
                          <span className="strategy-collapse-title">{rec.name}</span>
                          {isAdmin && (
                            <button
                              type="button"
                              className="inline-edit-name-btn"
                              title="快捷修改策略名称（管理员）"
                              onClick={(e) => startInlineRename(rec, e)}
                            >
                              <Pencil size={12} />
                            </button>
                          )}
                        </div>
                      )}

                      <div className="collapse-head-right" onClick={(e) => e.stopPropagation()}>
                        <span
                          className="head-updated-time mono-num"
                          title={`更新于 ${rec.updated_at || '—'}`}
                        >
                          {formatCompactUpdatedAt(rec.updated_at)}
                        </span>
                        <button
                          type="button"
                          className="head-edit-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            openEdit(rec, false);
                          }}
                        >
                          <Edit3 size={12} /> 编辑
                        </button>
                        <span className="switch-mini-pills">
                          {miniBadges.map((b) => {
                            const busy = togglingPillKey === `${rec.id}:${b.key}`;
                            return (
                              <button
                                key={b.key}
                                type="button"
                                disabled={Boolean(togglingPillKey)}
                                className={`switch-mini-pill is-clickable ${b.on ? `is-on ${b.cls}` : 'is-off'} ${
                                  busy ? 'is-busy' : ''
                                }`}
                                title={`点击${b.on ? '关闭' : '开启'}「${b.fullName}」`}
                                onClick={(e) => handlePillClick(rec, b.key, e)}
                              >
                                {b.label}
                              </button>
                            );
                          })}
                        </span>
                        <label className="switch">
                          <input
                            type="checkbox"
                            checked={Boolean(rec.enabled)}
                            onChange={() => onToggleRule(rec)}
                          />
                          <span className="slider" />
                        </label>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="strategy-expand-body">
                        <div className="rule-meta-chips">
                          <span className="mode-chip is-range">
                            {getCategoryLabel(rec.category)}
                          </span>
                          {gp.daily_exclude_limit !== null &&
                            gp.daily_exclude_limit !== undefined &&
                            gp.daily_exclude_limit !== '' && (
                              <span className="path-chip mono-num">
                                排除上限 {gp.daily_exclude_limit}条/日
                              </span>
                            )}
                          {blCount > 0 && (
                            <span className="blacklist-badge mono-num">
                              <Ban size={12} /> 黑名单 {blCount} 个VID
                            </span>
                          )}
                          {sw.next_day_restore_enabled && (
                            <span className="restore-badge mono-num">
                              <Clock size={12} /> 次日美西{' '}
                              {String(ndr.restore_hour_la ?? 2).padStart(2, '0')}:
                              {String(ndr.restore_minute_la ?? 0).padStart(2, '0')} 拉回
                            </span>
                          )}
                          {sw.boost_start_enabled && (
                            <span className="boost-badge mono-num">
                              <Flame size={12} /> 开启加热 ${bc.daily_budget_usd ?? 10}/日 ·{' '}
                              {getBoostScheduleLabel(bc)}
                              {bc.max_concurrent_videos ? ` · 上限${bc.max_concurrent_videos}条` : ''}
                            </span>
                          )}
                          {sw.boost_stop_enabled && (
                            <span className="boost-badge mono-num">
                              停热已开启 ({bStopItems.length}条)
                            </span>
                          )}
                          <span className={`usage-chip ${usedBy > 0 ? 'is-used' : ''}`}>
                            已关联 {usedBy} 个任务
                          </span>
                        </div>

                        {exItems.length > 0 ||
                        pbItems.length > 0 ||
                        sw.next_day_restore_enabled ||
                        sw.boost_start_enabled ||
                        sw.boost_stop_enabled ? (
                          <div className="rule-preview-list">
                            {exItems.map((r, idx) => (
                              <div
                                key={`ex-${idx}`}
                                className={`rule-preview-row is-exclude-row ${
                                  !sw.exclude_enabled || r.enabled === false ? 'is-off' : ''
                                }`}
                              >
                                <div className="rule-preview-top">
                                  <span className="action-tag is-exclude">
                                    {sw.exclude_enabled ? '排除' : '排除·已关'}
                                  </span>
                                  <span className="rule-preview-name">{r.name}</span>
                                </div>
                                <div className="rule-preview-conds mono-num">
                                  {(r.conditions || []).map(formatConditionText).join(' 且 ')}
                                </div>
                              </div>
                            ))}
                            {pbItems.map((r, idx) => (
                              <div
                                key={`pb-${idx}`}
                                className={`rule-preview-row is-pullback-row ${
                                  !sw.pullback_enabled || r.enabled === false ? 'is-off' : ''
                                }`}
                              >
                                <div className="rule-preview-top">
                                  <span className="action-tag is-pullback">
                                    {sw.pullback_enabled ? '拉回' : '拉回·已关'}
                                  </span>
                                  <span className="rule-preview-name">{r.name}</span>
                                </div>
                                <div className="rule-preview-conds mono-num">
                                  {(r.conditions || []).map(formatConditionText).join(' 且 ')}
                                </div>
                              </div>
                            ))}
                            {sw.next_day_restore_enabled && (
                              <div className="rule-preview-row is-restore-row">
                                <div className="rule-preview-top">
                                  <span className="action-tag is-restore">次日</span>
                                  <span className="rule-preview-name">
                                    美西 {String(ndr.restore_hour_la ?? 2).padStart(2, '0')}:
                                    {String(ndr.restore_minute_la ?? 0).padStart(2, '0')}{' '}
                                    自动释放昨日排除
                                  </span>
                                </div>
                                <div className="rule-preview-conds mono-num">
                                  自产：{getRestoreModeShortLabel(ndr.self_produced_mode)} · 非自产：
                                  {getRestoreModeShortLabel(
                                    ndr.non_self_produced_mode || ndr.creator_mode || ndr.other_mode
                                  )}
                                  {ndr.max_consecutive_exclude_days
                                    ? ` · 连续排除≥${ndr.max_consecutive_exclude_days}天停拉`
                                    : ' · 连续排除不限天数'}
                                </div>
                              </div>
                            )}
                            {sw.boost_start_enabled &&
                              bStartItems.map((r, idx) => (
                                <div key={`bs-${idx}`} className="rule-preview-row is-boost-start-row">
                                  <div className="rule-preview-top">
                                    <span className="action-tag is-boost-start">加热</span>
                                    <span className="rule-preview-name">{r.name}</span>
                                  </div>
                                  <div className="rule-preview-conds mono-num">
                                    {(r.conditions || []).map(formatConditionText).join(' 且 ')}
                                  </div>
                                </div>
                              ))}
                            {sw.boost_stop_enabled &&
                              bStopItems.map((r, idx) => (
                                <div key={`be-${idx}`} className="rule-preview-row is-boost-stop-row">
                                  <div className="rule-preview-top">
                                    <span className="action-tag is-boost-stop">停热</span>
                                    <span className="rule-preview-name">{r.name}</span>
                                  </div>
                                  <div className="rule-preview-conds mono-num">
                                    {(r.conditions || []).map(formatConditionText).join(' 且 ')}
                                  </div>
                                </div>
                              ))}
                          </div>
                        ) : (
                          <div className="formula-note">暂未配置排除、拉回或加热条件</div>
                        )}

                        <div className="task-card-foot">
                          <span className="updated-time">更新于 {rec.updated_at || '—'}</span>
                          <div className="card-ops">
                            <button
                              type="button"
                              className="text-btn"
                              onClick={() => openEdit(rec, true)}
                            >
                              <Copy size={14} /> 复制
                            </button>
                            <button
                              type="button"
                              className="text-btn"
                              onClick={() => openEdit(rec, false)}
                            >
                              <Edit3 size={14} /> 编辑
                            </button>
                            {isAdmin && (
                              <button
                                type="button"
                                className="text-btn is-danger"
                                onClick={() => handleDeleteClick(rec)}
                              >
                                <Trash2 size={14} />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>
    );
  }

  return (
    <form className="editor-shell" onSubmit={handleSubmit}>
      <div className="main-content editor-scroll">
        <div className="sub-back-bar">
          <button type="button" className="back-link-btn" onClick={() => setSubView('list')}>
            <ArrowLeft size={14} /> 返回策略列表
          </button>
          <span className="sub-back-title">{editingId ? '编辑执行策略' : '新建执行策略'}</span>
        </div>

        {/* 独立面板：策略基本信息与全局参数（无序号、无策略类型、无执行后验证） */}
        <section className="step-card">
          <div className="step-head">
            <div className="step-head-left">
              <div>
                <div className="section-title">策略基本信息与全局参数</div>
                <div className="section-hint">排除策略与拉回策略共享以下基准参数，未填写默认为空</div>
              </div>
            </div>
            <label className="status-toggle-chip">
              <span>{enabled ? '启用中' : '已暂停'}</span>
              <span className="switch">
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={(e) => setEnabled(e.target.checked)}
                />
                <span className="slider" />
              </span>
            </label>
          </div>

          <div>
            <label className="field-label">
              策略名称 <span className="req-star">*</span>
            </label>
            <input
              type="text"
              className="std-input"
              value={name}
              placeholder="如：GMV Max-美国完整策略 v3.2"
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div>
            <label className="field-label">每日排除上限 (条)</label>
            <input
              type="number"
              step="1"
              className="std-input mono-num"
              value={globalParams.daily_exclude_limit}
              placeholder="留空则不限制，如 100"
              onChange={(e) =>
                setGlobalParams((p) => ({ ...p, daily_exclude_limit: e.target.value }))
              }
            />
          </div>

          <div className="formula-note">
            目标CPA 计算口径：近7个完整店铺日 AOV ÷ TikTok 计划实时目标ROI (roas_bid)
          </div>

          <div className="module-switches-box">
            <div className="module-switches-head">
              <span className="field-label" style={{ marginBottom: 0 }}>
                功能模块独立开关（关闭 = 不再对该维度执行操作，保持现状）
              </span>
            </div>
            <div className="module-switches-grid">
              {[
                { key: 'exclude_enabled', label: '排除', cls: 'is-exclude' },
                { key: 'pullback_enabled', label: '盘中加入', cls: 'is-pullback' },
                { key: 'next_day_restore_enabled', label: '次日拉回', cls: 'is-restore' },
                { key: 'boost_start_enabled', label: '开启加热', cls: 'is-boost-start' },
                { key: 'boost_stop_enabled', label: '停止加热', cls: 'is-boost-stop' },
              ].map((item) => {
                const isOn = Boolean(moduleSwitches[item.key]);
                return (
                  <label
                    key={item.key}
                    className={`module-switch-chip ${isOn ? `is-on ${item.cls}` : 'is-off'}`}
                  >
                    <span className="module-switch-label">{item.label}</span>
                    <span className="switch">
                      <input
                        type="checkbox"
                        checked={isOn}
                        onChange={(e) => updateModuleSwitch(item.key, e.target.checked)}
                      />
                      <span className="slider" />
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
        </section>

        {/* 独立面板：排除策略 */}
        <section className={`step-card panel-exclude ${moduleSwitches.exclude_enabled ? '' : 'is-module-off'}`}>
          <div className="step-head">
            <div className="step-head-left">
              <span className="panel-icon is-exclude">
                <ShieldAlert size={16} />
              </span>
              <div>
                <div className="section-title">排除策略</div>
                <div className="section-hint">命中任一条即立即排除，条内条件为 AND 关系（点击条目展开/折叠）</div>
              </div>
            </div>
            <div className="step-head-actions">
              <label className="status-toggle-chip">
                <span>{moduleSwitches.exclude_enabled ? '已开启' : '已关闭'}</span>
                <span className="switch">
                  <input
                    type="checkbox"
                    checked={Boolean(moduleSwitches.exclude_enabled)}
                    onChange={(e) => updateModuleSwitch('exclude_enabled', e.target.checked)}
                  />
                  <span className="slider" />
                </span>
              </label>
              {moduleSwitches.exclude_enabled && (
                <button type="button" className="btn-secondary sm is-exclude-btn" onClick={excludeOps.addItem}>
                  <Plus size={14} /> 添加排除策略
                </button>
              )}
            </div>
          </div>

          {!moduleSwitches.exclude_enabled ? (
            <div className="section-hint">
              已关闭：系统不再执行排除操作，原有素材保持现状（已保留 {excludeItems.length} 条排除规则，重新开启即生效）。
            </div>
          ) : excludeItems.length === 0 ? (
            <div className="panel-empty-hint">
              当前为空，点击右上角「+ 添加排除策略」按需配置
            </div>
          ) : (
            <div className="subrules-stack">
              {excludeItems.map((rule) => {
                const isOpen = Boolean(expandedSubRuleMap[rule.id]);
                return (
                  <div
                    key={rule.id}
                    className={`rule-edit-box is-exclude-box ${isOpen ? 'is-open' : 'is-collapsed'}`}
                  >
                    {isOpen ? (
                      <>
                        <div className="rule-edit-head">
                          <button
                            type="button"
                            className="subrule-toggle-btn"
                            title="折叠条件"
                            onClick={() => toggleSubRuleExpand(rule.id)}
                          >
                            <ChevronDown size={16} />
                          </button>
                          <input
                            type="text"
                            className="cfg-input"
                            value={rule.name}
                            placeholder="排除策略名称，如：新素材空烧"
                            onChange={(e) => excludeOps.updateItem(rule.id, { name: e.target.value })}
                          />
                          <button
                            type="button"
                            className="slot-del"
                            title="删除此排除策略"
                            onClick={() => excludeOps.removeItem(rule.id)}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>

                        {renderConditionRows(rule, excludeOps)}

                        <button
                          type="button"
                          className="text-btn add-cond-btn"
                          onClick={() => excludeOps.addCondition(rule.id)}
                        >
                          <Plus size={14} /> 添加 AND 条件
                        </button>
                      </>
                    ) : (
                      <div
                        className="subrule-collapse-head"
                        onClick={() => toggleSubRuleExpand(rule.id)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            toggleSubRuleExpand(rule.id);
                          }
                        }}
                      >
                        <span className="collapse-chevron">
                          <ChevronRight size={16} />
                        </span>
                        <span className="subrule-collapse-name">
                          {rule.name?.trim() || '未命名排除策略'}
                        </span>
                        <span className="subrule-cond-count mono-num">
                          {(rule.conditions || []).length} 个条件
                        </span>
                        <button
                          type="button"
                          className="slot-del"
                          title="删除此排除策略"
                          onClick={(e) => {
                            e.stopPropagation();
                            excludeOps.removeItem(rule.id);
                          }}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* 独立面板：拉回策略（含盘中加入 + 次日自动拉回 + 黑名单 VID 永不拉回） */}
        <section className="step-card panel-pullback">
          <div className="step-head">
            <div className="step-head-left">
              <span className="panel-icon is-pullback">
                <RotateCcw size={16} />
              </span>
              <div>
                <div className="section-title">盘中加入 / 拉回策略</div>
                <div className="section-hint">满足任一拉回判定且不在黑名单内时自动拉回，条内条件为 AND（与次日拉回独立控制）</div>
              </div>
            </div>
            <div className="step-head-actions">
              <label className="status-toggle-chip">
                <span>{moduleSwitches.pullback_enabled ? '已开启' : '已关闭'}</span>
                <span className="switch">
                  <input
                    type="checkbox"
                    checked={Boolean(moduleSwitches.pullback_enabled)}
                    onChange={(e) => updateModuleSwitch('pullback_enabled', e.target.checked)}
                  />
                  <span className="slider" />
                </span>
              </label>
              {moduleSwitches.pullback_enabled && (
                <button type="button" className="btn-secondary sm is-pullback-btn" onClick={pullbackOps.addItem}>
                  <Plus size={14} /> 添加拉回策略
                </button>
              )}
            </div>
          </div>

          {!moduleSwitches.pullback_enabled ? (
            <div className="section-hint">
              已关闭：系统不再执行盘中加入/拉回操作，原有已排除素材保持现状（已保留 {pullbackItems.length} 条规则；不影响下方次日拉回开关）。
            </div>
          ) : pullbackItems.length === 0 ? (
            <div className="panel-empty-hint">
              当前为空，点击右上角「+ 添加拉回策略」按需配置
            </div>
          ) : (
            <div className="subrules-stack">
              {pullbackItems.map((rule) => {
                const isOpen = Boolean(expandedSubRuleMap[rule.id]);
                return (
                  <div
                    key={rule.id}
                    className={`rule-edit-box is-pullback-box ${isOpen ? 'is-open' : 'is-collapsed'}`}
                  >
                    {isOpen ? (
                      <>
                        <div className="rule-edit-head">
                          <button
                            type="button"
                            className="subrule-toggle-btn"
                            title="折叠条件"
                            onClick={() => toggleSubRuleExpand(rule.id)}
                          >
                            <ChevronDown size={16} />
                          </button>
                          <input
                            type="text"
                            className="cfg-input"
                            value={rule.name}
                            placeholder="拉回策略名称，如：自产视频低CPA拉回"
                            onChange={(e) => pullbackOps.updateItem(rule.id, { name: e.target.value })}
                          />
                          <button
                            type="button"
                            className="slot-del"
                            title="删除此拉回策略"
                            onClick={() => pullbackOps.removeItem(rule.id)}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>

                        {renderConditionRows(rule, pullbackOps)}

                        <button
                          type="button"
                          className="text-btn add-cond-btn"
                          onClick={() => pullbackOps.addCondition(rule.id)}
                        >
                          <Plus size={14} /> 添加 AND 条件
                        </button>
                      </>
                    ) : (
                      <div
                        className="subrule-collapse-head"
                        onClick={() => toggleSubRuleExpand(rule.id)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            toggleSubRuleExpand(rule.id);
                          }
                        }}
                      >
                        <span className="collapse-chevron">
                          <ChevronRight size={16} />
                        </span>
                        <span className="subrule-collapse-name">
                          {rule.name?.trim() || '未命名拉回策略'}
                        </span>
                        <span className="subrule-cond-count mono-num">
                          {(rule.conditions || []).length} 个条件
                        </span>
                        <button
                          type="button"
                          className="slot-del"
                          title="删除此拉回策略"
                          onClick={(e) => {
                            e.stopPropagation();
                            pullbackOps.removeItem(rule.id);
                          }}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* 次日美西定时筛选拉回昨日排除素材（隶属拉回策略面板） */}
          <div className="restore-subpanel">
            <div className="blacklist-subhead">
              <div className="restore-title-row">
                <Clock size={13} />
                <span>次日定时拉回昨日排除素材（美西时间）</span>
              </div>
              <label className="status-toggle-chip">
                <span>{moduleSwitches.next_day_restore_enabled ? '已开启' : '已关闭'}</span>
                <span className="switch">
                  <input
                    type="checkbox"
                    checked={Boolean(moduleSwitches.next_day_restore_enabled)}
                    onChange={(e) => updateModuleSwitch('next_day_restore_enabled', e.target.checked)}
                  />
                  <span className="slider" />
                </span>
              </label>
            </div>

            {moduleSwitches.next_day_restore_enabled ? (
              <div className="restore-fields-body">
                <div className="grid-2">
                  <div>
                    <label className="field-label">美西执行时间（自动适配冬夏令时）</label>
                    <div className="restore-time-row">
                      <select
                        className="std-input mono-num"
                        value={nextDayRestore.restore_hour_la}
                        onChange={(e) =>
                          setNextDayRestore((p) => ({ ...p, restore_hour_la: Number(e.target.value) }))
                        }
                      >
                        {Array.from({ length: 24 }, (_, h) => (
                          <option key={h} value={h}>
                            {String(h).padStart(2, '0')} 时
                          </option>
                        ))}
                      </select>
                      <span className="restore-colon">:</span>
                      <select
                        className="std-input mono-num"
                        value={nextDayRestore.restore_minute_la}
                        onChange={(e) =>
                          setNextDayRestore((p) => ({ ...p, restore_minute_la: Number(e.target.value) }))
                        }
                      >
                        {[0, 10, 15, 20, 30, 45].map((m) => (
                          <option key={m} value={m}>
                            {String(m).padStart(2, '0')} 分
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="field-label">连续排除停拉上限（天）</label>
                    <input
                      type="number"
                      step="1"
                      min="1"
                      className="std-input mono-num"
                      value={nextDayRestore.max_consecutive_exclude_days}
                      placeholder="默认 3（留空不限制）"
                      onChange={(e) =>
                        setNextDayRestore((p) => ({
                          ...p,
                          max_consecutive_exclude_days: e.target.value,
                        }))
                      }
                    />
                  </div>
                </div>

                <div className="grid-2">
                  <div>
                    <label className="field-label">自产视频拉回规则</label>
                    <select
                      className="std-input"
                      value={nextDayRestore.self_produced_mode}
                      onChange={(e) =>
                        setNextDayRestore((p) => ({ ...p, self_produced_mode: e.target.value }))
                      }
                    >
                      {NEXT_DAY_RESTORE_MODES.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="field-label">非自产视频拉回规则</label>
                    <select
                      className="std-input"
                      value={
                        nextDayRestore.non_self_produced_mode ||
                        nextDayRestore.creator_mode ||
                        nextDayRestore.other_mode ||
                        'orders_only'
                      }
                      onChange={(e) => {
                        const v = e.target.value;
                        setNextDayRestore((p) => ({
                          ...p,
                          non_self_produced_mode: v,
                          creator_mode: v,
                          other_mode: v,
                        }));
                      }}
                    >
                      {NEXT_DAY_RESTORE_MODES.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="formula-note">
                  美西 {String(nextDayRestore.restore_hour_la).padStart(2, '0')}:
                  {String(nextDayRestore.restore_minute_la).padStart(2, '0')}（对应北京冬令时{' '}
                  {String((nextDayRestore.restore_hour_la + 16) % 24).padStart(2, '0')}:
                  {String(nextDayRestore.restore_minute_la).padStart(2, '0')} / 夏令时{' '}
                  {String((nextDayRestore.restore_hour_la + 15) % 24).padStart(2, '0')}:
                  {String(nextDayRestore.restore_minute_la).padStart(2, '0')}）
                  自动筛选释放昨日系统排除的素材；自动剔除黑名单 VID、昨日已提前拉回及连续排除满上限的素材。
                </div>
              </div>
            ) : (
              <div className="section-hint">
                开启后，系统会在次日美西指定时间按视频类型自动释放昨日排除的素材（防止广告池越排越空）。
              </div>
            )}
          </div>

          {/* 黑名单视频 VID 区块（隶属拉回策略面板，最高优先级拦截） */}
          <div className="blacklist-subpanel">
            <div className="blacklist-subhead">
              <div className="blacklist-title-row">
                <Ban size={13} />
                <span>黑名单视频（填入黑名单 VID，永不拉回）</span>
              </div>
              {blacklistVids.length > 0 && (
                <button
                  type="button"
                  className="text-btn is-danger"
                  onClick={() => setBlacklistVids([])}
                >
                  清空 ({blacklistVids.length})
                </button>
              )}
            </div>

            <div className="blacklist-input-row">
              <textarea
                className="blacklist-textarea mono-num"
                rows={2}
                value={vidDraft}
                placeholder="粘贴黑名单 vid，支持换行、逗号或空格批量分隔..."
                onChange={(e) => setVidDraft(e.target.value)}
              />
              <button
                type="button"
                className="btn-secondary sm"
                onClick={handleAddBlacklistVids}
                disabled={!vidDraft.trim()}
              >
                <Plus size={13} /> 添加 VID
              </button>
            </div>

            {blacklistVids.length > 0 && (
              <div className="vid-chips">
                {blacklistVids.map((vid) => (
                  <span key={vid} className="vid-chip mono-num">
                    <Ban size={11} />
                    <span>{vid}</span>
                    <button
                      type="button"
                      className="vid-chip-del"
                      onClick={() => handleRemoveVid(vid)}
                      title="移除"
                    >
                      <X size={11} />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* 独立面板：加热策略（开启加热 & 停止加热各自独立开关） */}
        <section className="step-card panel-boost">
          <div className="step-head">
            <div className="step-head-left">
              <span className="panel-icon is-boost">
                <Flame size={16} />
              </span>
              <div>
                <div className="section-title">加热与停热策略</div>
                <div className="section-hint">
                  「开启加热」与「停止加热」各自独立开关；关闭任一项后不再执行该项操作，原有状态保持不变
                </div>
              </div>
            </div>
          </div>

          {/* 子区块 1：开启加热（独立开关 + 预算时段参数 + 执行加热规则） */}
          <div className={`boost-rules-section ${moduleSwitches.boost_start_enabled ? '' : 'is-module-off'}`}>
            <div className="boost-subhead">
              <div>
                <div className="boost-subtitle is-start">开启加热（当前未加热时命中即开）</div>
                <div className="section-hint">命中任一条即发起加热，条内条件为 AND 关系</div>
              </div>
              <div className="step-head-actions">
                <label className="status-toggle-chip">
                  <span>{moduleSwitches.boost_start_enabled ? '已开启' : '已关闭'}</span>
                  <span className="switch">
                    <input
                      type="checkbox"
                      checked={Boolean(moduleSwitches.boost_start_enabled)}
                      onChange={(e) => updateModuleSwitch('boost_start_enabled', e.target.checked)}
                    />
                    <span className="slider" />
                  </span>
                </label>
                {moduleSwitches.boost_start_enabled && (
                  <button
                    type="button"
                    className="btn-secondary sm is-boost-btn"
                    onClick={boostStartOps.addItem}
                  >
                    <Plus size={14} /> 添加加热规则
                  </button>
                )}
              </div>
            </div>

            {!moduleSwitches.boost_start_enabled ? (
              <div className="section-hint">
                已关闭：系统不再新开任何加热会话，原有素材保持现状（已保留 {boostStartItems.length} 条加热规则与预算参数）。
              </div>
            ) : (
              <>
                {/* 加热预算与风控参数 */}
                <div className="boost-params-box">
                  <div className="grid-2">
                    <div>
                      <label className="field-label">单条视频加热日预算 ($)</label>
                      <input
                        type="number"
                        step="1"
                        min="10"
                        className="std-input mono-num"
                        value={boostConfig.daily_budget_usd}
                        placeholder="最低 10，如 10"
                        onChange={(e) =>
                          setBoostConfig((p) => ({ ...p, daily_budget_usd: e.target.value }))
                        }
                      />
                    </div>
                    <div>
                      <label className="field-label">单计划同时加热上限 (条)</label>
                      <input
                        type="number"
                        step="1"
                        min="1"
                        max="100"
                        className="std-input mono-num"
                        value={boostConfig.max_concurrent_videos}
                        placeholder="留空不限（官方上限100）"
                        onChange={(e) =>
                          setBoostConfig((p) => ({ ...p, max_concurrent_videos: e.target.value }))
                        }
                      />
                    </div>
                  </div>

                  <div>
                    <label className="field-label">加热时段设置（起始默认当前时间）</label>
                    <select
                      className="std-input"
                      value={boostConfig.schedule_mode}
                      onChange={(e) =>
                        setBoostConfig((p) => ({ ...p, schedule_mode: e.target.value }))
                      }
                    >
                      {BOOST_SCHEDULE_MODES.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {boostConfig.schedule_mode === 'hours_later' && (
                    <div>
                      <label className="field-label">持续加热时长（小时后自动结束）</label>
                      <input
                        type="number"
                        step="1"
                        min="1"
                        max="720"
                        className="std-input mono-num"
                        value={boostConfig.duration_hours}
                        placeholder="如 6、12、24"
                        onChange={(e) =>
                          setBoostConfig((p) => ({ ...p, duration_hours: e.target.value }))
                        }
                      />
                    </div>
                  )}

                  {boostConfig.schedule_mode === 'next_day_time' && (
                    <div>
                      <label className="field-label">美西第二天结束时间（自动换算 UTC+0）</label>
                      <div className="restore-time-row">
                        <select
                          className="std-input mono-num"
                          value={boostConfig.next_day_end_hour_la}
                          onChange={(e) =>
                            setBoostConfig((p) => ({
                              ...p,
                              next_day_end_hour_la: Number(e.target.value),
                            }))
                          }
                        >
                          {Array.from({ length: 24 }, (_, h) => (
                            <option key={h} value={h}>
                              次日 {String(h).padStart(2, '0')} 时
                            </option>
                          ))}
                        </select>
                        <span className="restore-colon">:</span>
                        <select
                          className="std-input mono-num"
                          value={boostConfig.next_day_end_minute_la}
                          onChange={(e) =>
                            setBoostConfig((p) => ({
                              ...p,
                              next_day_end_minute_la: Number(e.target.value),
                            }))
                          }
                        >
                          {[0, 15, 30, 45, 59].map((m) => (
                            <option key={m} value={m}>
                              {String(m).padStart(2, '0')} 分
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="field-label">当天停止加热后，是否允许当天二次开启</label>
                    <select
                      className="std-input"
                      value={boostConfig.allow_reboost_same_day ? 'true' : 'false'}
                      onChange={(e) =>
                        setBoostConfig((p) => ({
                          ...p,
                          allow_reboost_same_day: e.target.value === 'true',
                        }))
                      }
                    >
                      <option value="false">否 — 当天止损停热后锁定，次日美西 00:00 重置（推荐）</option>
                      <option value="true">是 — 当天指标重新达标后允许再次自动加热</option>
                    </select>
                  </div>
                </div>

                {boostStartItems.length === 0 ? (
                  <div className="panel-empty-hint">暂未配置执行加热条件</div>
                ) : (
                  <div className="subrules-stack">
                    {boostStartItems.map((rule) => {
                      const isOpen = Boolean(expandedSubRuleMap[rule.id]);
                      return (
                        <div
                          key={rule.id}
                          className={`rule-edit-box is-boost-start-box ${isOpen ? 'is-open' : 'is-collapsed'}`}
                        >
                          {isOpen ? (
                            <>
                              <div className="rule-edit-head">
                                <button
                                  type="button"
                                  className="subrule-toggle-btn"
                                  title="折叠条件"
                                  onClick={() => toggleSubRuleExpand(rule.id)}
                                >
                                  <ChevronDown size={16} />
                                </button>
                                <input
                                  type="text"
                                  className="cfg-input"
                                  value={rule.name}
                                  placeholder="加热规则名称，如：高转化低CPA加热"
                                  onChange={(e) =>
                                    boostStartOps.updateItem(rule.id, { name: e.target.value })
                                  }
                                />
                                <button
                                  type="button"
                                  className="slot-del"
                                  title="删除此加热规则"
                                  onClick={() => boostStartOps.removeItem(rule.id)}
                                >
                                  <Trash2 size={15} />
                                </button>
                              </div>
                              {renderConditionRows(rule, boostStartOps)}
                              <button
                                type="button"
                                className="text-btn add-cond-btn"
                                onClick={() => boostStartOps.addCondition(rule.id)}
                              >
                                <Plus size={14} /> 添加 AND 条件
                              </button>
                            </>
                          ) : (
                            <div
                              className="subrule-collapse-head"
                              onClick={() => toggleSubRuleExpand(rule.id)}
                              role="button"
                              tabIndex={0}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  toggleSubRuleExpand(rule.id);
                                }
                              }}
                            >
                              <span className="collapse-chevron">
                                <ChevronRight size={16} />
                              </span>
                              <span className="subrule-collapse-name">
                                {rule.name?.trim() || '未命名加热规则'}
                              </span>
                              <span className="subrule-cond-count mono-num">
                                {(rule.conditions || []).length} 个条件
                              </span>
                              <button
                                type="button"
                                className="slot-del"
                                title="删除此加热规则"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  boostStartOps.removeItem(rule.id);
                                }}
                              >
                                <Trash2 size={15} />
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>

          {/* 子区块 2：停止加热（独立开关 + 停止加热规则） */}
          <div className={`boost-rules-section ${moduleSwitches.boost_stop_enabled ? '' : 'is-module-off'}`}>
            <div className="boost-subhead">
              <div>
                <div className="boost-subtitle is-stop">停止加热（加热中命中即停，独立兜底止损）</div>
                <div className="section-hint">开启后命中任一停热规则（或命中排除规则）即停热；关闭后不再执行任何停热操作</div>
              </div>
              <div className="step-head-actions">
                <label className="status-toggle-chip">
                  <span>{moduleSwitches.boost_stop_enabled ? '已开启' : '已关闭'}</span>
                  <span className="switch">
                    <input
                      type="checkbox"
                      checked={Boolean(moduleSwitches.boost_stop_enabled)}
                      onChange={(e) => updateModuleSwitch('boost_stop_enabled', e.target.checked)}
                    />
                    <span className="slider" />
                  </span>
                </label>
                {moduleSwitches.boost_stop_enabled && (
                  <button
                    type="button"
                    className="btn-secondary sm is-boost-stop-btn"
                    onClick={boostStopOps.addItem}
                  >
                    <Plus size={14} /> 添加停热规则
                  </button>
                )}
              </div>
            </div>

            {!moduleSwitches.boost_stop_enabled ? (
              <div className="section-hint">
                已关闭：系统不再执行任何停止加热操作，原有加热中的视频保持现状（已保留 {boostStopItems.length} 条停热规则）。
              </div>
            ) : boostStopItems.length === 0 ? (
              <div className="panel-empty-hint">暂未配置停止加热条件</div>
            ) : (
              <div className="subrules-stack">
                {boostStopItems.map((rule) => {
                  const isOpen = Boolean(expandedSubRuleMap[rule.id]);
                  return (
                    <div
                      key={rule.id}
                      className={`rule-edit-box is-boost-stop-box ${isOpen ? 'is-open' : 'is-collapsed'}`}
                    >
                      {isOpen ? (
                        <>
                          <div className="rule-edit-head">
                            <button
                              type="button"
                              className="subrule-toggle-btn"
                              title="折叠条件"
                              onClick={() => toggleSubRuleExpand(rule.id)}
                            >
                              <ChevronDown size={16} />
                            </button>
                            <input
                              type="text"
                              className="cfg-input"
                              value={rule.name}
                              placeholder="停热规则名称，如：CPA超线停止加热"
                              onChange={(e) =>
                                boostStopOps.updateItem(rule.id, { name: e.target.value })
                              }
                            />
                            <button
                              type="button"
                              className="slot-del"
                              title="删除此停热规则"
                              onClick={() => boostStopOps.removeItem(rule.id)}
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                          {renderConditionRows(rule, boostStopOps)}
                          <button
                            type="button"
                            className="text-btn add-cond-btn"
                            onClick={() => boostStopOps.addCondition(rule.id)}
                          >
                            <Plus size={14} /> 添加 AND 条件
                          </button>
                        </>
                      ) : (
                        <div
                          className="subrule-collapse-head"
                          onClick={() => toggleSubRuleExpand(rule.id)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              toggleSubRuleExpand(rule.id);
                            }
                          }}
                        >
                          <span className="collapse-chevron">
                            <ChevronRight size={16} />
                          </span>
                          <span className="subrule-collapse-name">
                            {rule.name?.trim() || '未命名停热规则'}
                          </span>
                          <span className="subrule-cond-count mono-num">
                            {(rule.conditions || []).length} 个条件
                          </span>
                          <button
                            type="button"
                            className="slot-del"
                            title="删除此停热规则"
                            onClick={(e) => {
                              e.stopPropagation();
                              boostStopOps.removeItem(rule.id);
                            }}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {!validation.valid && (
            <div className="inline-alert is-error">
              <AlertCircle size={14} />
              <span>{validation.errors[0]}</span>
            </div>
          )}
        </section>
      </div>

      <footer className="sticky-footer">
        <button
          type="button"
          className="btn-secondary"
          onClick={() => setSubView('list')}
          disabled={saving}
        >
          取消
        </button>
        <button type="submit" className="btn-primary" disabled={saving || !validation.valid}>
          {saving ? '保存中...' : editingId ? '保存策略修改' : '保存到执行策略'}
        </button>
      </footer>
    </form>
  );
}

import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Ban,
  Copy,
  Database,
  Edit3,
  Plus,
  RotateCcw,
  ShieldAlert,
  Sliders,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  ENUM_OPERATORS,
  formatConditionText,
  getCategoryLabel,
  getMetricMeta,
  makeEmptyCondition,
  makeEmptyRuleItem,
  makeGmvMaxTemplate,
  parseBlacklistVids,
  RULE_METRICS,
  RULE_OPERATORS,
  validateRuleSet,
  VIDEO_TYPE_OPTIONS,
} from '../utils/ruleValidator.js';
import { RULE_TABLE_COLUMNS } from '../services/bitableService.js';

export default function RuleEngineView({
  rules = [],
  tasks = [],
  missingRuleColumns = [],
  hasRuleTable = true,
  loading = false,
  saving = false,
  onInitRuleTable,
  onSaveRule,
  onToggleRule,
  onDeleteRule,
}) {
  const [subView, setSubView] = useState('list'); // list | form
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

  const validation = useMemo(
    () =>
      validateRuleSet({
        rule_set_id: ruleSetId,
        name,
        global_params: globalParams,
        pullback_blacklist_vids: blacklistVids,
        rules: combinedRules,
      }),
    [ruleSetId, name, globalParams, blacklistVids, combinedRules]
  );

  const openCreate = (useTemplate = false) => {
    setEditingId(null);
    setRuleSetId('');
    setVidDraft('');
    if (useTemplate) {
      const tpl = makeGmvMaxTemplate();
      setName(tpl.name);
      setEnabled(true);
      setGlobalParams({
        target_roi: tpl.global_params.target_roi ?? '',
        target_cpa_basis: tpl.global_params.target_cpa_basis || 'shop_7d_full_day_aov',
        daily_exclude_limit: tpl.global_params.daily_exclude_limit ?? '',
      });
      setBlacklistVids(tpl.pullback_blacklist_vids || []);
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
    const cfg = rec.config || {};
    const gp = cfg.global_params || {};
    setGlobalParams({
      target_roi: gp.target_roi ?? '',
      target_cpa_basis: gp.target_cpa_basis || 'shop_7d_full_day_aov',
      daily_exclude_limit: gp.daily_exclude_limit ?? '',
    });
    setBlacklistVids(parseBlacklistVids(cfg.pullback_blacklist_vids));
    setVidDraft('');
    const all = cfg.rules || [];
    setExcludeItems(all.filter((r) => r.action !== 'pullback').map((r) => ({ ...r, action: 'exclude' })));
    setPullbackItems(all.filter((r) => r.action === 'pullback').map((r) => ({ ...r, action: 'pullback' })));
    setSubView('form');
  };

  const makeSectionHandlers = (setter, action) => ({
    addItem: () => setter((prev) => [...prev, makeEmptyRuleItem(action)]),
    updateItem: (id, patch) =>
      setter((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r))),
    removeItem: (id) => setter((prev) => prev.filter((r) => r.id !== id)),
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
      global_params: globalParams,
      pullback_blacklist_vids: finalVids,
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
          <h2>初始化「策略引擎」数据表</h2>
          <p className="muted">
            将自动在飞书策略表中补齐以下标准列（兼容已有「规则引擎」表），供所有定时任务直接关联复用：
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
            {saving ? '正在初始化...' : '一键初始化策略引擎表'}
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
          <button type="button" className="btn-secondary sm" onClick={() => openCreate(true)}>
            <Sparkles size={13} /> GMV完整模板
          </button>
          <button type="button" className="btn-primary" onClick={() => openCreate(false)}>
            <Plus size={15} /> 新建策略
          </button>
        </div>

        {loading ? (
          <div className="empty-box">正在同步策略引擎数据...</div>
        ) : rules.length === 0 ? (
          <div className="empty-box">
            <div className="empty-icon">
              <Sliders size={22} />
            </div>
            <p>还没有配置任何执行策略</p>
            <div className="empty-btn-row">
              <button type="button" className="btn-primary" onClick={() => openCreate(true)}>
                <Sparkles size={14} /> 一键导入 GMV Max v3.2 完整策略
              </button>
              <button type="button" className="btn-secondary" onClick={() => openCreate(false)}>
                从空白新建
              </button>
            </div>
          </div>
        ) : (
          <div className="task-list">
            {rules.map((rec) => {
              const gp = rec.config?.global_params || {};
              const usedBy = usageCountMap[rec.rule_set_id] || 0;
              const blCount = (rec.config?.pullback_blacklist_vids || []).length;
              const allItems = rec.config?.rules || [];
              const exItems = allItems.filter((r) => r.action !== 'pullback');
              const pbItems = allItems.filter((r) => r.action === 'pullback');

              return (
                <article key={rec.id} className={`task-card ${!rec.enabled ? 'is-disabled' : ''}`}>
                  <div className="task-accent is-rule" />
                  <div className="task-body">
                    <div className="task-card-head">
                      <div className="task-head-left">
                        <div className="task-title-line">
                          <span className="task-item-title">{rec.name}</span>
                          <span className="mode-chip is-range">
                            {getCategoryLabel(rec.category)}
                          </span>
                        </div>
                        <div className="rule-meta-chips">
                          <span className="path-chip mono-num">ID: {rec.rule_set_id}</span>
                          {gp.target_roi !== null && gp.target_roi !== undefined && gp.target_roi !== '' && (
                            <span className="path-chip mono-num">目标ROI {gp.target_roi}</span>
                          )}
                          {gp.daily_exclude_limit !== null && gp.daily_exclude_limit !== undefined && gp.daily_exclude_limit !== '' && (
                            <span className="path-chip mono-num">
                              排除上限 {gp.daily_exclude_limit}条/日
                            </span>
                          )}
                          {blCount > 0 && (
                            <span className="blacklist-badge mono-num">
                              <Ban size={11} /> 黑名单 {blCount} 个VID
                            </span>
                          )}
                          <span className={`usage-chip ${usedBy > 0 ? 'is-used' : ''}`}>
                            已关联 {usedBy} 个任务
                          </span>
                        </div>
                      </div>
                      <label className="switch">
                        <input
                          type="checkbox"
                          checked={Boolean(rec.enabled)}
                          onChange={() => onToggleRule(rec)}
                        />
                        <span className="slider" />
                      </label>
                    </div>

                    {(exItems.length > 0 || pbItems.length > 0) ? (
                      <div className="rule-preview-list">
                        {exItems.map((r, idx) => (
                          <div key={`ex-${idx}`} className={`rule-preview-row ${r.enabled === false ? 'is-off' : ''}`}>
                            <span className="action-tag is-exclude">排除</span>
                            <span className="rule-preview-name">{r.name}</span>
                            <span className="rule-preview-conds mono-num">
                              {(r.conditions || []).map(formatConditionText).join(' 且 ')}
                            </span>
                          </div>
                        ))}
                        {pbItems.map((r, idx) => (
                          <div key={`pb-${idx}`} className={`rule-preview-row ${r.enabled === false ? 'is-off' : ''}`}>
                            <span className="action-tag is-pullback">拉回</span>
                            <span className="rule-preview-name">{r.name}</span>
                            <span className="rule-preview-conds mono-num">
                              {(r.conditions || []).map(formatConditionText).join(' 且 ')}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="formula-note">暂未配置排除或拉回条件</div>
                    )}

                    <div className="task-card-foot">
                      <span className="updated-time">更新于 {rec.updated_at || '—'}</span>
                      <div className="card-ops">
                        <button type="button" className="text-btn" onClick={() => openEdit(rec, true)}>
                          <Copy size={13} /> 复制
                        </button>
                        <button type="button" className="text-btn" onClick={() => openEdit(rec, false)}>
                          <Edit3 size={13} /> 编辑
                        </button>
                        <button
                          type="button"
                          className="text-btn is-danger"
                          onClick={() => handleDeleteClick(rec)}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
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

          <div className="grid-2">
            <div>
              <label className="field-label">目标 ROI</label>
              <input
                type="number"
                step="0.1"
                className="std-input mono-num"
                value={globalParams.target_roi}
                placeholder="留空则不设置，如 8.2"
                onChange={(e) =>
                  setGlobalParams((p) => ({ ...p, target_roi: e.target.value }))
                }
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
          </div>

          <div className="formula-note">
            目标CPA 计算口径：近7个完整店铺日 AOV ÷ 目标ROI
            {globalParams.target_roi !== '' ? `（${globalParams.target_roi}）` : '（未填写）'}
          </div>
        </section>

        {/* 独立面板：排除策略 */}
        <section className="step-card panel-exclude">
          <div className="step-head">
            <div className="step-head-left">
              <span className="panel-icon is-exclude">
                <ShieldAlert size={15} />
              </span>
              <div>
                <div className="section-title">排除策略</div>
                <div className="section-hint">命中任一条即立即排除，条内条件为 AND 关系</div>
              </div>
            </div>
            <button type="button" className="btn-secondary sm is-exclude-btn" onClick={excludeOps.addItem}>
              <Plus size={13} /> 添加排除策略
            </button>
          </div>

          {excludeItems.length === 0 ? (
            <div className="panel-empty-hint">
              当前为空，点击右上角「+ 添加排除策略」按需配置
            </div>
          ) : (
            <div className="date-ranges-stack">
              {excludeItems.map((rule) => (
                <div key={rule.id} className="rule-edit-box is-exclude-box">
                  <div className="rule-edit-head">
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
                      <Trash2 size={14} />
                    </button>
                  </div>

                  {renderConditionRows(rule, excludeOps)}

                  <button
                    type="button"
                    className="text-btn add-cond-btn"
                    onClick={() => excludeOps.addCondition(rule.id)}
                  >
                    <Plus size={13} /> 添加 AND 条件
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 独立面板：拉回策略（含拉回判定条件 + 黑名单 VID 永不拉回） */}
        <section className="step-card panel-pullback">
          <div className="step-head">
            <div className="step-head-left">
              <span className="panel-icon is-pullback">
                <RotateCcw size={15} />
              </span>
              <div>
                <div className="section-title">拉回策略</div>
                <div className="section-hint">满足任一拉回判定且不在黑名单内时自动拉回，条内条件为 AND</div>
              </div>
            </div>
            <button type="button" className="btn-secondary sm is-pullback-btn" onClick={pullbackOps.addItem}>
              <Plus size={13} /> 添加拉回策略
            </button>
          </div>

          {pullbackItems.length === 0 ? (
            <div className="panel-empty-hint">
              当前为空，点击右上角「+ 添加拉回策略」按需配置
            </div>
          ) : (
            <div className="date-ranges-stack">
              {pullbackItems.map((rule) => (
                <div key={rule.id} className="rule-edit-box is-pullback-box">
                  <div className="rule-edit-head">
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
                      <Trash2 size={14} />
                    </button>
                  </div>

                  {renderConditionRows(rule, pullbackOps)}

                  <button
                    type="button"
                    className="text-btn add-cond-btn"
                    onClick={() => pullbackOps.addCondition(rule.id)}
                  >
                    <Plus size={13} /> 添加 AND 条件
                  </button>
                </div>
              ))}
            </div>
          )}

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
          {saving ? '保存中...' : editingId ? '保存策略修改' : '保存到策略引擎表'}
        </button>
      </footer>
    </form>
  );
}

import React, { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  RefreshCw,
  Trash2,
  Edit3,
  Copy,
  Check,
  AlertCircle,
  Clock,
  Code2,
  Database,
  ArrowLeft,
  Search,
  X,
  Layers,
  RotateCcw,
  Calendar,
  CalendarRange,
  Repeat,
} from 'lucide-react';
import { bitableService, REQUIRED_COLUMNS } from './services/bitableService.js';
import {
  addDays,
  buildExportPayload,
  getIntervalMeta,
  getTodayBeijingDate,
  uid,
  validateScheduleConfig,
} from './utils/scheduleValidator.js';
import ComboInput from './components/ComboInput.jsx';
import TimelineBar from './components/TimelineBar.jsx';
import SlotsGroupEditor from './components/SlotsGroupEditor.jsx';

function makeEmptySlot(start = '07:00', end = '10:00', interval = 10) {
  return {
    id: uid('slot'),
    start_time: start,
    end_time: end,
    interval_minutes: interval,
  };
}

function makeNextSlotFrom(existingSlots) {
  const last = existingSlots[existingSlots.length - 1];
  let nextStart = '12:00';
  let nextEnd = '14:00';
  if (last && last.end_time && last.end_time < '22:00') {
    nextStart = last.end_time;
    const [h, m] = nextStart.split(':').map(Number);
    const endH = Math.min(h + 2, 24);
    nextEnd = `${String(endH).padStart(2, '0')}:${endH === 24 ? '00' : String(m).padStart(2, '0')}`;
  }
  return makeEmptySlot(nextStart, nextEnd, 20);
}

function makeEmptyDateRange(existingRanges = []) {
  const today = getTodayBeijingDate();
  let start = today;
  if (existingRanges.length > 0) {
    const sortedEnds = existingRanges
      .map((r) => r.end_date)
      .filter(Boolean)
      .sort();
    const maxEnd = sortedEnds[sortedEnds.length - 1];
    if (maxEnd) {
      start = addDays(maxEnd, 1);
    }
  }
  return {
    id: uid('range'),
    start_date: start,
    end_date: addDays(start, 6),
    time_slots: [makeEmptySlot('07:00', '10:00', 10)],
  };
}

export default function App() {
  const [mode, setMode] = useState('loading');
  const [missingColumns, setMissingColumns] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);

  const [view, setView] = useState('list');
  const [showJsonModal, setShowJsonModal] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);

  // 列表筛选
  const [filterProduct, setFilterProduct] = useState('');
  const [filterSite, setFilterSite] = useState('');
  const [filterAdGroup, setFilterAdGroup] = useState('');
  const [searchText, setSearchText] = useState('');

  // 表单状态
  const [editingId, setEditingId] = useState(null);
  const [product, setProduct] = useState('');
  const [site, setSite] = useState('');
  const [adGroup, setAdGroup] = useState('');
  const [item, setItem] = useState('');
  const [enabled, setEnabled] = useState(true);

  // 执行日层级：daily | date_ranges
  const [scheduleType, setScheduleType] = useState('daily');
  const [dailySlots, setDailySlots] = useState([makeEmptySlot('07:00', '10:00', 10)]);
  const [dateRanges, setDateRanges] = useState([makeEmptyDateRange([])]);

  const showToast = (text, type = 'success') => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 2600);
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const list = await bitableService.listTasks();
      setTasks(list);
    } catch (err) {
      showToast(`读取表格失败：${err?.message || '未知错误'}`, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    (async () => {
      const res = await bitableService.init();
      setMode(res.mode);
      setMissingColumns(res.missingColumns || []);
      if ((res.missingColumns || []).length === 0) {
        await loadData();
      } else {
        setLoading(false);
      }
    })();
  }, []);

  const handleInitSchema = async () => {
    setSaving(true);
    try {
      const missing = await bitableService.ensureSchema();
      setMissingColumns(missing);
      if (missing.length === 0) {
        showToast('标准字段已自动创建完成');
        await loadData();
      } else {
        showToast(`仍有字段未创建：${missing.join('、')}`, 'error');
      }
    } catch (err) {
      showToast(`初始化字段失败：${err?.message || '请确认你有表格编辑权限'}`, 'error');
    } finally {
      setSaving(false);
    }
  };

  // 级联下拉联想选项
  const productOptions = useMemo(() => tasks.map((t) => t.product), [tasks]);
  const siteOptions = useMemo(() => {
    const scoped = product ? tasks.filter((t) => t.product === product) : tasks;
    return [...scoped.map((t) => t.site), ...tasks.map((t) => t.site)];
  }, [tasks, product]);
  const adGroupOptions = useMemo(() => {
    const scoped = tasks.filter(
      (t) => (!product || t.product === product) && (!site || t.site === site)
    );
    return [...scoped.map((t) => t.ad_group), ...tasks.map((t) => t.ad_group)];
  }, [tasks, product, site]);
  const itemOptions = useMemo(() => {
    const scoped = tasks.filter(
      (t) =>
        (!product || t.product === product) &&
        (!site || t.site === site) &&
        (!adGroup || t.ad_group === adGroup)
    );
    return [...scoped.map((t) => t.item), ...tasks.map((t) => t.item)];
  }, [tasks, product, site, adGroup]);

  // 列表筛选
  const filterProducts = useMemo(
    () => Array.from(new Set(tasks.map((t) => t.product).filter(Boolean))),
    [tasks]
  );
  const filterSites = useMemo(
    () =>
      Array.from(
        new Set(
          tasks
            .filter((t) => !filterProduct || t.product === filterProduct)
            .map((t) => t.site)
            .filter(Boolean)
        )
      ),
    [tasks, filterProduct]
  );
  const filterAdGroups = useMemo(
    () =>
      Array.from(
        new Set(
          tasks
            .filter(
              (t) =>
                (!filterProduct || t.product === filterProduct) &&
                (!filterSite || t.site === filterSite)
            )
            .map((t) => t.ad_group)
            .filter(Boolean)
        )
      ),
    [tasks, filterProduct, filterSite]
  );

  const hasActiveFilter = Boolean(filterProduct || filterSite || filterAdGroup || searchText);
  const resetFilters = () => {
    setFilterProduct('');
    setFilterSite('');
    setFilterAdGroup('');
    setSearchText('');
  };

  const filteredTasks = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return tasks.filter((t) => {
      if (filterProduct && t.product !== filterProduct) return false;
      if (filterSite && t.site !== filterSite) return false;
      if (filterAdGroup && t.ad_group !== filterAdGroup) return false;
      if (q) {
        const hay = `${t.product} ${t.site} ${t.ad_group} ${t.item}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [tasks, filterProduct, filterSite, filterAdGroup, searchText]);

  const enabledCount = useMemo(
    () => filteredTasks.filter((t) => t.enabled).length,
    [filteredTasks]
  );

  const currentSchedule = useMemo(
    () =>
      scheduleType === 'daily'
        ? { schedule_type: 'daily', time_slots: dailySlots }
        : { schedule_type: 'date_ranges', date_ranges: dateRanges },
    [scheduleType, dailySlots, dateRanges]
  );

  const validation = useMemo(() => validateScheduleConfig(currentSchedule), [currentSchedule]);

  const duplicateTask = useMemo(() => {
    const p = product.trim();
    const s = site.trim();
    const a = adGroup.trim();
    const i = item.trim();
    if (!p || !s || !a || !i) return null;
    return (
      tasks.find(
        (t) =>
          t.id !== editingId &&
          t.product === p &&
          t.site === s &&
          t.ad_group === a &&
          t.item === i
      ) || null
    );
  }, [tasks, editingId, product, site, adGroup, item]);

  const openCreateForm = () => {
    setEditingId(null);
    setProduct(filterProduct || '');
    setSite(filterSite || '');
    setAdGroup(filterAdGroup || '');
    setItem('');
    setEnabled(true);
    setScheduleType('daily');
    setDailySlots([makeEmptySlot('07:00', '10:00', 10)]);
    setDateRanges([makeEmptyDateRange([])]);
    setView('form');
  };

  const openEditForm = (task, asCopy = false) => {
    setEditingId(asCopy ? null : task.id);
    setProduct(task.product || '');
    setSite(task.site || '');
    setAdGroup(task.ad_group || '');
    setItem(asCopy ? '' : task.item || '');
    setEnabled(task.enabled ?? true);

    const sch = task.schedule || { schedule_type: 'daily', time_slots: [] };
    if (sch.schedule_type === 'date_ranges' && (sch.date_ranges || []).length > 0) {
      setScheduleType('date_ranges');
      setDateRanges(
        sch.date_ranges.map((r) => ({
          id: uid('range'),
          start_date: r.start_date || getTodayBeijingDate(),
          end_date: r.end_date || getTodayBeijingDate(),
          time_slots:
            (r.time_slots || []).length > 0
              ? r.time_slots.map((s) => ({ ...s, id: uid('slot') }))
              : [makeEmptySlot('07:00', '10:00', 10)],
        }))
      );
      setDailySlots([makeEmptySlot('07:00', '10:00', 10)]);
    } else {
      setScheduleType('daily');
      setDailySlots(
        (sch.time_slots || []).length > 0
          ? sch.time_slots.map((s) => ({ ...s, id: uid('slot') }))
          : [makeEmptySlot('07:00', '10:00', 10)]
      );
      setDateRanges([makeEmptyDateRange([])]);
    }
    setView('form');
  };

  // 日期段操作
  const addDateRange = () => {
    setDateRanges((prev) => [...prev, makeEmptyDateRange(prev)]);
  };

  const updateDateRange = (rangeId, patch) => {
    setDateRanges((prev) => prev.map((r) => (r.id === rangeId ? { ...r, ...patch } : r)));
  };

  const removeDateRange = (rangeId) => {
    setDateRanges((prev) => prev.filter((r) => r.id !== rangeId));
  };

  const addRangeSlot = (rangeId) => {
    setDateRanges((prev) =>
      prev.map((r) =>
        r.id === rangeId ? { ...r, time_slots: [...r.time_slots, makeNextSlotFrom(r.time_slots)] } : r
      )
    );
  };

  const updateRangeSlot = (rangeId, slotId, patch) => {
    setDateRanges((prev) =>
      prev.map((r) =>
        r.id === rangeId
          ? {
              ...r,
              time_slots: r.time_slots.map((s) => (s.id === slotId ? { ...s, ...patch } : s)),
            }
          : r
      )
    );
  };

  const removeRangeSlot = (rangeId, slotId) => {
    setDateRanges((prev) =>
      prev.map((r) =>
        r.id === rangeId
          ? { ...r, time_slots: r.time_slots.filter((s) => s.id !== slotId) }
          : r
      )
    );
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!product.trim() || !site.trim() || !adGroup.trim() || !item.trim()) {
      showToast('请完整填写 产品、站点、广告组、商品 四个层级', 'error');
      return;
    }
    if (duplicateTask) {
      showToast('该四级商品已存在任务，请直接编辑原记录避免重复', 'error');
      return;
    }
    if (!validation.valid) {
      showToast(validation.errors[0], 'error');
      return;
    }

    setSaving(true);
    try {
      await bitableService.saveTask({
        id: editingId,
        product: product.trim(),
        site: site.trim(),
        ad_group: adGroup.trim(),
        item: item.trim(),
        enabled,
        schedule: validation.normalized,
      });
      await loadData();
      setView('list');
      showToast(editingId ? '已更新并同步至飞书表格' : '已新增并同步至飞书表格');
    } catch (err) {
      showToast(`保存失败：${err?.message || '未知错误'}`, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (task) => {
    try {
      await bitableService.toggleEnabled(task.id, !task.enabled);
      setTasks((prev) =>
        prev.map((t) => (t.id === task.id ? { ...t, enabled: !t.enabled } : t))
      );
    } catch (err) {
      showToast(`状态更新失败：${err?.message || '未知错误'}`, 'error');
    }
  };

  const handleDelete = async (task) => {
    if (!window.confirm(`确认删除「${task.product} / ${task.item}」的定时编排？`)) return;
    try {
      await bitableService.deleteTask(task.id);
      setTasks((prev) => prev.filter((t) => t.id !== task.id));
      showToast('已从表格删除');
    } catch (err) {
      showToast(`删除失败：${err?.message || '未知错误'}`, 'error');
    }
  };

  const exportJsonText = useMemo(
    () => JSON.stringify(buildExportPayload(tasks), null, 2),
    [tasks]
  );

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(exportJsonText);
      setCopiedJson(true);
      setTimeout(() => setCopiedJson(false), 1800);
    } catch {
      showToast('复制失败，请手动全选复制', 'error');
    }
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-left">
          {view === 'form' ? (
            <button
              type="button"
              className="back-icon-btn"
              onClick={() => setView('list')}
              title="返回列表"
            >
              <ArrowLeft size={16} />
            </button>
          ) : (
            <div className="brand-mark">
              <Layers size={15} />
            </div>
          )}
          <div>
            <div className="topbar-title-row">
              <h1 className="topbar-title">
                {view === 'form' ? (editingId ? '编辑定时编排' : '新建定时编排') : '广告定时编排'}
              </h1>
              <span className={`sync-badge ${mode === 'feishu' ? 'is-feishu' : 'is-local'}`}>
                <i className="sync-dot" />
                {mode === 'feishu' ? '已连接飞书' : mode === 'local' ? '本地预览' : '连接中'}
              </span>
            </div>
            <div className="topbar-sub">北京时间 (UTC+8) · 左闭右开 [开始, 结束)</div>
          </div>
        </div>

        <div className="topbar-actions">
          <button
            type="button"
            className="icon-btn"
            title="预览整表 JSON"
            onClick={() => setShowJsonModal(true)}
          >
            <Code2 size={15} />
          </button>
          <button
            type="button"
            className="icon-btn"
            title="刷新同步"
            onClick={loadData}
            disabled={loading}
          >
            <RefreshCw size={15} className={loading ? 'spin' : ''} />
          </button>
        </div>
      </header>

      {toast && (
        <div className={`toast ${toast.type === 'error' ? 'is-error' : 'is-success'}`}>
          {toast.type === 'error' ? <AlertCircle size={14} /> : <Check size={14} />}
          <span>{toast.text}</span>
        </div>
      )}

      {missingColumns.length > 0 ? (
        <main className="main-content">
          <div className="init-card">
            <div className="init-icon">
              <Database size={22} />
            </div>
            <h2>初始化飞书数据表字段</h2>
            <p className="muted">当前数据表缺少以下标准列，点击下方按钮即可自动创建：</p>
            <div className="col-tags">
              {REQUIRED_COLUMNS.map((c) => (
                <span
                  key={c.key}
                  className={`col-tag ${missingColumns.includes(c.name) ? 'is-missing' : 'is-ok'}`}
                >
                  {c.name}
                </span>
              ))}
            </div>
            <button
              type="button"
              className="btn-primary full-width"
              onClick={handleInitSchema}
              disabled={saving}
            >
              {saving ? '正在创建字段...' : '一键初始化标准字段'}
            </button>
          </div>
        </main>
      ) : view === 'list' ? (
        <main className="main-content">
          <div className="stats-strip">
            <div className="stat-item">
              <span className="stat-label">全部任务</span>
              <strong className="stat-val">{filteredTasks.length}</strong>
            </div>
            <div className="stat-divider" />
            <div className="stat-item">
              <span className="stat-label">运行中</span>
              <strong className="stat-val is-active">{enabledCount}</strong>
            </div>
            <div className="stat-divider" />
            <div className="stat-item">
              <span className="stat-label">已暂停</span>
              <strong className="stat-val is-muted">{filteredTasks.length - enabledCount}</strong>
            </div>
            <div className="stat-spacer" />
            <button type="button" className="btn-primary" onClick={openCreateForm}>
              <Plus size={15} />
              <span>新建编排</span>
            </button>
          </div>

          <div className="filter-panel">
            <div className="search-box">
              <Search size={14} />
              <input
                type="text"
                placeholder="检索产品、站点、广告组或商品..."
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
              />
              {searchText && (
                <button type="button" className="clear-x" onClick={() => setSearchText('')}>
                  <X size={13} />
                </button>
              )}
            </div>

            <div className="filter-row">
              <div className="select-wrap">
                <select
                  className={filterProduct ? 'has-val' : ''}
                  value={filterProduct}
                  onChange={(e) => {
                    setFilterProduct(e.target.value);
                    setFilterSite('');
                    setFilterAdGroup('');
                  }}
                >
                  <option value="">全部产品</option>
                  {filterProducts.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </div>
              <div className="select-wrap">
                <select
                  className={filterSite ? 'has-val' : ''}
                  value={filterSite}
                  onChange={(e) => {
                    setFilterSite(e.target.value);
                    setFilterAdGroup('');
                  }}
                >
                  <option value="">全部站点</option>
                  {filterSites.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div className="select-wrap">
                <select
                  className={filterAdGroup ? 'has-val' : ''}
                  value={filterAdGroup}
                  onChange={(e) => setFilterAdGroup(e.target.value)}
                >
                  <option value="">全部广告组</option>
                  {filterAdGroups.map((a) => (
                    <option key={a} value={a}>{a}</option>
                  ))}
                </select>
              </div>
              {hasActiveFilter && (
                <button type="button" className="reset-btn" onClick={resetFilters} title="清空筛选">
                  <RotateCcw size={13} />
                </button>
              )}
            </div>
          </div>

          {loading ? (
            <div className="empty-box">正在同步飞书表格数据...</div>
          ) : filteredTasks.length === 0 ? (
            <div className="empty-box">
              <div className="empty-icon">
                <Clock size={22} strokeWidth={1.6} />
              </div>
              <p>{hasActiveFilter ? '没有符合筛选条件的任务' : '还没有配置任何定时任务'}</p>
              <button
                type="button"
                className="btn-secondary"
                onClick={hasActiveFilter ? resetFilters : openCreateForm}
              >
                {hasActiveFilter ? '清空筛选' : '创建第一条编排'}
              </button>
            </div>
          ) : (
            <div className="task-list">
              {filteredTasks.map((task) => {
                const sch = task.schedule || { schedule_type: 'daily', time_slots: [] };
                const isDateRanges = sch.schedule_type === 'date_ranges';
                return (
                  <article key={task.id} className={`task-card ${!task.enabled ? 'is-disabled' : ''}`}>
                    <div className="task-accent" />
                    <div className="task-body">
                      <div className="task-card-head">
                        <div className="task-head-left">
                          <div className="task-title-line">
                            <span className="task-item-title">{task.item}</span>
                            <span className={`mode-chip ${isDateRanges ? 'is-range' : 'is-daily'}`}>
                              {isDateRanges ? (
                                <>
                                  <CalendarRange size={11} /> 日期范围 ({sch.date_ranges?.length || 0}段)
                                </>
                              ) : (
                                <>
                                  <Repeat size={11} /> 每天执行
                                </>
                              )}
                            </span>
                          </div>
                          <div className="task-path">
                            <span className="path-chip">{task.product}</span>
                            <span className="path-sep">/</span>
                            <span className="path-chip">{task.site}</span>
                            <span className="path-sep">/</span>
                            <span className="path-text">{task.ad_group}</span>
                          </div>
                        </div>
                        <label className="switch">
                          <input
                            type="checkbox"
                            checked={Boolean(task.enabled)}
                            onChange={() => handleToggle(task)}
                          />
                          <span className="slider" />
                        </label>
                      </div>

                      {!isDateRanges ? (
                        <div className="card-schedule-block">
                          <TimelineBar slots={sch.time_slots || []} compact />
                          <div className="slot-pills">
                            {(sch.time_slots || []).map((s, idx) => {
                              const meta = getIntervalMeta(s.interval_minutes);
                              return (
                                <span key={idx} className="slot-pill">
                                  <i className="slot-dot" style={{ backgroundColor: meta.color }} />
                                  <span className="mono-num">
                                    {s.start_time}–{s.end_time}
                                  </span>
                                  <span className="slot-freq-tag">{meta.label}</span>
                                </span>
                              );
                            })}
                          </div>
                        </div>
                      ) : (
                        <div className="card-ranges-list">
                          {(sch.date_ranges || []).map((r, rIdx) => (
                            <div key={rIdx} className="card-range-item">
                              <div className="card-range-date">
                                <Calendar size={12} />
                                <span className="mono-num">
                                  {r.start_date} 至 {r.end_date}
                                </span>
                              </div>
                              <div className="slot-pills">
                                {(r.time_slots || []).map((s, sIdx) => {
                                  const meta = getIntervalMeta(s.interval_minutes);
                                  return (
                                    <span key={sIdx} className="slot-pill">
                                      <i className="slot-dot" style={{ backgroundColor: meta.color }} />
                                      <span className="mono-num">
                                        {s.start_time}–{s.end_time}
                                      </span>
                                      <span className="slot-freq-tag">{meta.label}</span>
                                    </span>
                                  );
                                })}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="task-card-foot">
                        <span className="updated-time">更新于 {task.updated_at || '—'}</span>
                        <div className="card-ops">
                          <button
                            type="button"
                            className="text-btn"
                            onClick={() => openEditForm(task, true)}
                            title="复制规则到新商品"
                          >
                            <Copy size={13} /> 复制
                          </button>
                          <button
                            type="button"
                            className="text-btn"
                            onClick={() => openEditForm(task, false)}
                          >
                            <Edit3 size={13} /> 编辑
                          </button>
                          <button
                            type="button"
                            className="text-btn is-danger"
                            onClick={() => handleDelete(task)}
                            title="删除"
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
      ) : (
        <form className="editor-shell" onSubmit={handleSave}>
          <div className="main-content editor-scroll">
            {/* Step 01: 投放对象层级 */}
            <section className="step-card">
              <div className="step-head">
                <div className="step-head-left">
                  <span className="step-num">01</span>
                  <div>
                    <div className="section-title">投放对象层级</div>
                    <div className="section-hint">下拉联想已有项，也支持直接输入新名称</div>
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

              <div className="grid-2">
                <ComboInput
                  label="产品"
                  required
                  value={product}
                  onChange={setProduct}
                  options={productOptions}
                  placeholder="选择或输入产品"
                />
                <ComboInput
                  label="站点"
                  required
                  value={site}
                  onChange={setSite}
                  options={siteOptions}
                  placeholder="如 美国 / US / UK"
                />
              </div>

              <div className="grid-2">
                <ComboInput
                  label="广告组"
                  required
                  value={adGroup}
                  onChange={setAdGroup}
                  options={adGroupOptions}
                  placeholder="选择或输入广告组"
                />
                <ComboInput
                  label="商品"
                  required
                  value={item}
                  onChange={setItem}
                  options={itemOptions}
                  placeholder="SKU 或商品标识"
                />
              </div>

              {duplicateTask && (
                <div className="inline-alert is-warn">
                  <AlertCircle size={14} />
                  <span>
                    该四级商品已存在记录。
                    <button
                      type="button"
                      className="inline-link"
                      onClick={() => openEditForm(duplicateTask, false)}
                    >
                      点此直接编辑原任务
                    </button>
                  </span>
                </div>
              )}
            </section>

            {/* Step 02: 执行日层级 */}
            <section className="step-card">
              <div className="step-head">
                <div className="step-head-left">
                  <span className="step-num">02</span>
                  <div>
                    <div className="section-title">执行日设置</div>
                    <div className="section-hint">
                      选择每天固定执行，或按多段互不交叉的日期范围独立编排
                    </div>
                  </div>
                </div>
              </div>

              <div className="day-mode-tabs">
                <button
                  type="button"
                  className={`day-mode-btn ${scheduleType === 'daily' ? 'is-active' : ''}`}
                  onClick={() => setScheduleType('daily')}
                >
                  <Repeat size={14} />
                  <div>
                    <strong>每天执行</strong>
                    <span>每日按统一时段与频率运行</span>
                  </div>
                </button>
                <button
                  type="button"
                  className={`day-mode-btn ${scheduleType === 'date_ranges' ? 'is-active' : ''}`}
                  onClick={() => {
                    setScheduleType('date_ranges');
                    if (dateRanges.length === 0) {
                      setDateRanges([makeEmptyDateRange([])]);
                    }
                  }}
                >
                  <CalendarRange size={14} />
                  <div>
                    <strong>指定日期范围</strong>
                    <span>支持多段独立日期，日期不可交叉</span>
                  </div>
                </button>
              </div>
            </section>

            {/* Step 03: 时段与频率层级 */}
            <section className="step-card">
              <div className="step-head">
                <div className="step-head-left">
                  <span className="step-num">03</span>
                  <div>
                    <div className="section-title">
                      {scheduleType === 'daily' ? '每日时段与频率' : '各日期段下的时段与频率'}
                    </div>
                    <div className="section-hint">
                      北京时间 24 小时制 · 禁止跨天 · 禁止重叠 · 左闭右开 [开始, 结束)
                    </div>
                  </div>
                </div>
                {scheduleType === 'date_ranges' && (
                  <button type="button" className="btn-secondary sm" onClick={addDateRange}>
                    <Plus size={13} /> 新增日期段
                  </button>
                )}
              </div>

              {scheduleType === 'daily' ? (
                <SlotsGroupEditor
                  slots={dailySlots}
                  validation={validation.dailyValidation}
                  onAddSlot={() => setDailySlots((prev) => [...prev, makeNextSlotFrom(prev)])}
                  onUpdateSlot={(slotId, patch) =>
                    setDailySlots((prev) =>
                      prev.map((s) => (s.id === slotId ? { ...s, ...patch } : s))
                    )
                  }
                  onRemoveSlot={(slotId) =>
                    setDailySlots((prev) => prev.filter((s) => s.id !== slotId))
                  }
                />
              ) : (
                <div className="date-ranges-stack">
                  {dateRanges.map((range, rIdx) => {
                    const rangeErr = validation.rangeErrors?.[range.id];
                    const slotVal = validation.rangeValidations?.[range.id];
                    return (
                      <div
                        key={range.id}
                        className={`date-range-block ${rangeErr ? 'has-error' : ''}`}
                      >
                        <div className="date-range-head">
                          <div className="date-range-title">
                            <Calendar size={14} />
                            <span>日期段 {rIdx + 1}</span>
                          </div>
                          {dateRanges.length > 1 && (
                            <button
                              type="button"
                              className="slot-del"
                              onClick={() => removeDateRange(range.id)}
                              title="删除该日期段"
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>

                        <div className="date-inputs-row">
                          <div className="date-field">
                            <span className="date-field-label">开始日期</span>
                            <input
                              type="date"
                              className="date-input"
                              value={range.start_date}
                              onChange={(e) =>
                                updateDateRange(range.id, { start_date: e.target.value })
                              }
                            />
                          </div>
                          <span className="date-sep">至</span>
                          <div className="date-field">
                            <span className="date-field-label">结束日期</span>
                            <input
                              type="date"
                              className="date-input"
                              value={range.end_date}
                              onChange={(e) =>
                                updateDateRange(range.id, { end_date: e.target.value })
                              }
                            />
                          </div>
                        </div>

                        {rangeErr && <div className="slot-err-text">{rangeErr}</div>}

                        <div className="date-range-inner">
                          <SlotsGroupEditor
                            slots={range.time_slots}
                            validation={slotVal}
                            onAddSlot={() => addRangeSlot(range.id)}
                            onUpdateSlot={(slotId, patch) =>
                              updateRangeSlot(range.id, slotId, patch)
                            }
                            onRemoveSlot={(slotId) => removeRangeSlot(range.id, slotId)}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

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
              onClick={() => setView('list')}
              disabled={saving}
            >
              取消
            </button>
            <button
              type="submit"
              className="btn-primary"
              disabled={saving || !validation.valid || Boolean(duplicateTask)}
            >
              {saving ? '保存中...' : editingId ? '保存修改' : '保存到飞书表格'}
            </button>
          </footer>
        </form>
      )}

      {showJsonModal && (
        <div className="modal-mask" onClick={() => setShowJsonModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <span>当前整表标准 JSON 预览</span>
              <div className="modal-head-ops">
                <button type="button" className="btn-secondary sm" onClick={handleCopyJson}>
                  {copiedJson ? <Check size={13} /> : <Copy size={13} />}
                  <span>{copiedJson ? '已复制' : '复制'}</span>
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => setShowJsonModal(false)}
                >
                  <X size={15} />
                </button>
              </div>
            </div>
            <pre className="json-pre">{exportJsonText}</pre>
          </div>
        </div>
      )}
    </div>
  );
}

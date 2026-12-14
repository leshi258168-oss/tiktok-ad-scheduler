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
} from 'lucide-react';
import { bitableService, REQUIRED_COLUMNS } from './services/bitableService.js';
import {
  ALLOWED_INTERVALS,
  buildExportPayload,
  getIntervalMeta,
  validateTimeSlots,
} from './utils/scheduleValidator.js';
import ComboInput from './components/ComboInput.jsx';
import TimelineBar from './components/TimelineBar.jsx';

function makeEmptySlot(start = '07:00', end = '10:00', interval = 10) {
  return {
    id: `slot_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    start_time: start,
    end_time: end,
    interval_minutes: interval,
  };
}

export default function App() {
  const [mode, setMode] = useState('loading'); // loading | feishu | local
  const [missingColumns, setMissingColumns] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);

  // 视图状态：list | form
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
  const [slots, setSlots] = useState([makeEmptySlot('07:00', '10:00', 10)]);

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

  // 列表筛选选项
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

  // 实时强校验
  const validation = useMemo(() => validateTimeSlots(slots), [slots]);

  // 同一四级层级查重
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
    setSlots([makeEmptySlot('07:00', '10:00', 10)]);
    setView('form');
  };

  const openEditForm = (task, asCopy = false) => {
    setEditingId(asCopy ? null : task.id);
    setProduct(task.product || '');
    setSite(task.site || '');
    setAdGroup(task.ad_group || '');
    setItem(asCopy ? '' : task.item || '');
    setEnabled(task.enabled ?? true);
    setSlots(
      task.time_slots && task.time_slots.length > 0
        ? task.time_slots.map((s) => ({
            ...s,
            id: `slot_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          }))
        : [makeEmptySlot('07:00', '10:00', 10)]
    );
    setView('form');
  };

  const addSlot = () => {
    // 智能顺延：取最后一个有效结束时间作为下一段的默认开始时间
    const last = slots[slots.length - 1];
    let nextStart = '12:00';
    let nextEnd = '14:00';
    if (last && last.end_time && last.end_time < '22:00') {
      nextStart = last.end_time;
      const [h, m] = nextStart.split(':').map(Number);
      const endH = Math.min(h + 2, 24);
      nextEnd = `${String(endH).padStart(2, '0')}:${endH === 24 ? '00' : String(m).padStart(2, '0')}`;
    }
    setSlots((prev) => [...prev, makeEmptySlot(nextStart, nextEnd, 20)]);
  };

  const updateSlot = (id, patch) => {
    setSlots((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  };

  const removeSlot = (id) => {
    setSlots((prev) => prev.filter((s) => s.id !== id));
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
        time_slots: validation.normalized,
      });
      await loadData();
      setView('list');
      showToast(editingId ? '任务已更新并同步至飞书表格' : '任务已新增并同步至飞书表格');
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
          <div className="brand-dot" />
          <div>
            <h1 className="topbar-title">广告定时编排</h1>
            <div className="topbar-sub">
              <span>北京时间 · 左闭右开</span>
              <span className={`env-pill ${mode === 'feishu' ? 'is-feishu' : 'is-local'}`}>
                {mode === 'feishu' ? '飞书表格已连接' : mode === 'local' ? '本地预览模式' : '连接中...'}
              </span>
            </div>
          </div>
        </div>

        <div className="topbar-actions">
          <button
            type="button"
            className="icon-btn"
            title="预览完整 JSON 结构"
            onClick={() => setShowJsonModal(true)}
          >
            <Code2 size={15} />
          </button>
          <button
            type="button"
            className="icon-btn"
            title="刷新表格数据"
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
            <p className="muted">
              当前数据表缺少以下标准列，点击下方按钮即可自动创建，无需手动逐列配置：
            </p>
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
          <div className="list-toolbar">
            <div className="search-box">
              <Search size={14} />
              <input
                type="text"
                placeholder="搜索产品 / 站点 / 广告组 / 商品..."
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
              />
              {searchText && (
                <button type="button" className="clear-x" onClick={() => setSearchText('')}>
                  <X size={13} />
                </button>
              )}
            </div>
            <button type="button" className="btn-primary" onClick={openCreateForm}>
              <Plus size={15} />
              <span>新建编排</span>
            </button>
          </div>

          <div className="filter-row">
            <select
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

            <select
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

            <select value={filterAdGroup} onChange={(e) => setFilterAdGroup(e.target.value)}>
              <option value="">全部广告组</option>
              {filterAdGroups.map((a) => (
                <option key={a} value={a}>{a}</option>
              ))}
            </select>
          </div>

          <div className="list-meta">
            <span>共 {filteredTasks.length} 条任务</span>
            <span>启用 {filteredTasks.filter((t) => t.enabled).length} 条</span>
          </div>

          {loading ? (
            <div className="empty-box">正在同步飞书数据...</div>
          ) : filteredTasks.length === 0 ? (
            <div className="empty-box">
              <Clock size={26} strokeWidth={1.5} />
              <p>暂无匹配的定时任务</p>
              <button type="button" className="btn-secondary" onClick={openCreateForm}>
                添加第一条编排
              </button>
            </div>
          ) : (
            <div className="task-list">
              {filteredTasks.map((task) => (
                <div key={task.id} className={`task-card ${!task.enabled ? 'is-disabled' : ''}`}>
                  <div className="task-card-head">
                    <div className="task-path">
                      <span className="path-chip">{task.product}</span>
                      <span className="path-sep">/</span>
                      <span className="path-chip">{task.site}</span>
                      <span className="path-sep">/</span>
                      <span className="path-text">{task.ad_group}</span>
                    </div>
                    <label className="switch" title={task.enabled ? '已启用' : '已暂停'}>
                      <input
                        type="checkbox"
                        checked={Boolean(task.enabled)}
                        onChange={() => handleToggle(task)}
                      />
                      <span className="slider" />
                    </label>
                  </div>

                  <div className="task-item-title">{task.item}</div>

                  <TimelineBar slots={task.time_slots} compact />

                  <div className="slot-pills">
                    {(task.time_slots || []).map((s, idx) => {
                      const meta = getIntervalMeta(s.interval_minutes);
                      return (
                        <span key={idx} className="slot-pill">
                          <i className="slot-dot" style={{ backgroundColor: meta.color }} />
                          <span>
                            {s.start_time}-{s.end_time}
                          </span>
                          <b>{meta.short}</b>
                        </span>
                      );
                    })}
                  </div>

                  <div className="task-card-foot">
                    <span className="updated-time">{task.updated_at || '未记录时间'}</span>
                    <div className="card-ops">
                      <button
                        type="button"
                        className="text-btn"
                        onClick={() => openEditForm(task, true)}
                        title="复制时段规则到新商品"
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
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </main>
      ) : (
        <main className="main-content">
          <div className="form-header">
            <button type="button" className="back-btn" onClick={() => setView('list')}>
              <ArrowLeft size={15} /> 返回列表
            </button>
            <span className="form-mode-title">{editingId ? '编辑定时编排' : '新建定时编排'}</span>
          </div>

          <form className="editor-form" onSubmit={handleSave}>
            <section className="form-card">
              <div className="section-title">层级定位</div>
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
                  placeholder="如 US / UK / DE"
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
                  placeholder="SKU / 商品标识"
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

              <div className="toggle-row">
                <span>启用该商品定时任务</span>
                <label className="switch">
                  <input
                    type="checkbox"
                    checked={enabled}
                    onChange={(e) => setEnabled(e.target.checked)}
                  />
                  <span className="slider" />
                </label>
              </div>
            </section>

            <section className="form-card">
              <div className="section-head">
                <div>
                  <div className="section-title">执行时段与频率</div>
                  <div className="section-hint">
                    北京时间 · 禁止跨天 · 禁止重叠 · 左闭右开 [开始, 结束)
                  </div>
                </div>
                <button type="button" className="btn-secondary sm" onClick={addSlot}>
                  <Plus size={13} /> 添加时段
                </button>
              </div>

              <TimelineBar slots={slots} overlapSegments={validation.overlapSegments} />

              <div className="slots-editor">
                {slots.map((slot, idx) => {
                  const errMsg = validation.slotErrors[slot.id];
                  return (
                    <div key={slot.id} className={`slot-row ${errMsg ? 'has-error' : ''}`}>
                      <div className="slot-row-top">
                        <span className="slot-index">时段 {idx + 1}</span>
                        <div className="time-pair">
                          <input
                            type="text"
                            className="time-input"
                            value={slot.start_time}
                            placeholder="07:00"
                            maxLength={5}
                            onChange={(e) => updateSlot(slot.id, { start_time: e.target.value })}
                          />
                          <span className="time-dash">至</span>
                          <input
                            type="text"
                            className="time-input"
                            value={slot.end_time}
                            placeholder="10:00"
                            maxLength={5}
                            onChange={(e) => updateSlot(slot.id, { end_time: e.target.value })}
                          />
                        </div>
                        {slots.length > 1 && (
                          <button
                            type="button"
                            className="slot-del"
                            onClick={() => removeSlot(slot.id)}
                            title="移除时段"
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>

                      <div className="freq-pills">
                        {ALLOWED_INTERVALS.map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            className={`freq-btn ${
                              Number(slot.interval_minutes) === opt.value ? 'is-active' : ''
                            }`}
                            onClick={() => updateSlot(slot.id, { interval_minutes: opt.value })}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>

                      {errMsg && <div className="slot-err-text">{errMsg}</div>}
                    </div>
                  );
                })}
              </div>

              {!validation.valid && (
                <div className="inline-alert is-error">
                  <AlertCircle size={14} />
                  <span>{validation.errors[0]}</span>
                </div>
              )}
            </section>

            <div className="form-actions">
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
            </div>
          </form>
        </main>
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

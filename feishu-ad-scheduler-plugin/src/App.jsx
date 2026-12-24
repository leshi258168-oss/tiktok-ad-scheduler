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
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Repeat,
  Settings2,
  Sliders,
  Link2,
  KeyRound,
} from 'lucide-react';
import {
  bitableService,
  DEFAULT_HIERARCHY_NAMES,
  SYSTEM_COLUMNS,
} from './services/bitableService.js';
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
import FieldConfigModal from './components/FieldConfigModal.jsx';
import RuleEngineView from './components/RuleEngineView.jsx';
import AssetMappingView from './components/AssetMappingView.jsx';
import { formatAssetDisplayName } from './utils/assetValidator.js';
import { resolveModuleSwitches } from './utils/ruleValidator.js';

function formatCompactUpdatedAt(str) {
  const s = String(str || '').trim();
  if (!s) return '—';
  const m = s.match(/^\d{4}-(\d{2}-\d{2})\s+(\d{2}:\d{2})/);
  return m ? `${m[1]} ${m[2]}` : s;
}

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
    if (maxEnd) start = addDays(maxEnd, 1);
  }
  return {
    id: uid('range'),
    start_date: start,
    end_date: addDays(start, 6),
    time_slots: [makeEmptySlot('07:00', '10:00', 10)],
  };
}

export default function App() {
  const [activeTab, setActiveTab] = useState('tasks'); // tasks | rules | assets
  const [mode, setMode] = useState('loading');
  const [missingSystemColumns, setMissingSystemColumns] = useState([]);
  const [missingRuleColumns, setMissingRuleColumns] = useState([]);
  const [hasRuleTable, setHasRuleTable] = useState(true);
  const [missingAssetColumns, setMissingAssetColumns] = useState([]);
  const [hasAssetTable, setHasAssetTable] = useState(true);
  const [hierarchyFields, setHierarchyFields] = useState([]);
  const [allTextFields, setAllTextFields] = useState([]);
  const [isOwner, setIsOwner] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [expandedTaskMap, setExpandedTaskMap] = useState({});

  const [tasks, setTasks] = useState([]);
  const [rules, setRules] = useState([]);
  const [assets, setAssets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);

  const [view, setView] = useState('list');
  const [showJsonModal, setShowJsonModal] = useState(false);
  const [showFieldModal, setShowFieldModal] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);

  // 动态筛选
  const [filters, setFilters] = useState({});
  const [searchText, setSearchText] = useState('');

  // 任务表单状态
  const [editingId, setEditingId] = useState(null);
  const [formValues, setFormValues] = useState({});
  const [selectedRuleId, setSelectedRuleId] = useState('');
  const [selectedAssetId, setSelectedAssetId] = useState('');
  const [enabled, setEnabled] = useState(true);
  const [scheduleType, setScheduleType] = useState('daily');
  const [dailySlots, setDailySlots] = useState([makeEmptySlot('07:00', '10:00', 10)]);
  const [dateRanges, setDateRanges] = useState([makeEmptyDateRange([])]);

  const showToast = (text, type = 'success') => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 2600);
  };

  const applySchemaState = (res) => {
    if ('missingSystemColumns' in res) setMissingSystemColumns(res.missingSystemColumns || []);
    if ('hierarchyFields' in res) setHierarchyFields(res.hierarchyFields || []);
    if ('allTextFields' in res) setAllTextFields(res.allTextFields || []);
    if ('isOwner' in res) setIsOwner(Boolean(res.isOwner));
    if ('isAdmin' in res) setIsAdmin(Boolean(res.isAdmin));
    if ('hasRuleTable' in res) setHasRuleTable(Boolean(res.hasRuleTable));
    if ('missingRuleColumns' in res) setMissingRuleColumns(res.missingRuleColumns || []);
    if ('hasAssetTable' in res) setHasAssetTable(Boolean(res.hasAssetTable));
    if ('missingAssetColumns' in res) setMissingAssetColumns(res.missingAssetColumns || []);
  };

  const loadAllData = async (reloadMeta = false) => {
    setLoading(true);
    try {
      if (reloadMeta) {
        const [tMeta, rMeta, aMeta] = await Promise.all([
          bitableService.reloadTaskSchema(),
          bitableService.reloadRuleSchema(),
          bitableService.reloadAssetSchema(),
        ]);
        applySchemaState({ ...tMeta, ...rMeta, ...aMeta });
      }
      const [taskList, ruleList, assetList] = await Promise.all([
        bitableService.listTasks(),
        bitableService.listRules(),
        bitableService.listAssets(),
      ]);
      setTasks(taskList);
      setRules(ruleList);
      setAssets(assetList);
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
      applySchemaState(res);
      await loadAllData(false);
    })();
  }, []);

  const ruleMapById = useMemo(() => {
    const m = new Map();
    rules.forEach((r) => m.set(r.rule_set_id, r));
    return m;
  }, [rules]);

  const assetMapById = useMemo(() => {
    const m = new Map();
    assets.forEach((a) => m.set(a.asset_id, a));
    return m;
  }, [assets]);

  const handleInitTaskSchema = async () => {
    setSaving(true);
    try {
      const res = await bitableService.ensureTaskSchema();
      applySchemaState(res);
      showToast('定时编排表字段已初始化');
      await loadAllData(false);
    } catch (err) {
      showToast(`初始化失败：${err?.message || '请确认你有表格编辑权限'}`, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleInitRuleTable = async () => {
    setSaving(true);
    try {
      const res = await bitableService.ensureRuleSchema();
      applySchemaState(res);
      showToast('执行策略表字段已初始化');
      await loadAllData(false);
    } catch (err) {
      showToast(`初始化规则表失败：${err?.message || '未知错误'}`, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveFieldConfig = async (items) => {
    setSaving(true);
    try {
      const res = await bitableService.saveHierarchyConfig(items);
      applySchemaState(res);
      setFilters({});
      setShowFieldModal(false);
      await loadAllData(false);
      showToast('字段配置已更新并同步至飞书表头');
    } catch (err) {
      showToast(`更新字段失败：${err?.message || '未知错误'}`, 'error');
    } finally {
      setSaving(false);
    }
  };

  // ==================== 策略引擎操作 ====================

  const handleSaveRule = async (ruleObj) => {
    setSaving(true);
    try {
      await bitableService.saveRule(ruleObj);
      await loadAllData(false);
      showToast(ruleObj.id ? '策略已更新' : '规则策略已保存到飞书');
      return true;
    } catch (err) {
      showToast(`保存规则失败：${err?.message || '未知错误'}`, 'error');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleToggleRule = async (rec) => {
    try {
      await bitableService.toggleRuleEnabled(rec.id, !rec.enabled);
      setRules((prev) =>
        prev.map((r) => (r.id === rec.id ? { ...r, enabled: !r.enabled } : r))
      );
    } catch (err) {
      showToast(`更新规则状态失败：${err?.message || '未知错误'}`, 'error');
    }
  };

  const handleDeleteRule = async (rec) => {
    try {
      await bitableService.deleteRule(rec.id);
      setRules((prev) => prev.filter((r) => r.id !== rec.id));
      showToast('规则策略已删除');
    } catch (err) {
      showToast(`删除规则失败：${err?.message || '未知错误'}`, 'error');
    }
  };

  const handleQuickRenameRule = async (rec, newName) => {
    try {
      await bitableService.quickRenameRule(rec, newName);
      await loadAllData(false);
      showToast(`策略已重命名为「${newName}」`);
      return true;
    } catch (err) {
      showToast(`改名失败：${err?.message || '未知错误'}`, 'error');
      return false;
    }
  };

  const handleQuickToggleRuleSwitch = async (rec, switchKey) => {
    const labelMap = {
      exclude_enabled: '排除',
      pullback_enabled: '盘中加入',
      next_day_restore_enabled: '次日拉回',
      boost_start_enabled: '开启加热',
      boost_stop_enabled: '停止加热',
    };
    try {
      const nextVal = await bitableService.quickToggleRuleSwitch(rec, switchKey);
      await loadAllData(false);
      showToast(`「${rec.name}」已${nextVal ? '开启' : '关闭'}${labelMap[switchKey] || ''}`);
      return true;
    } catch (err) {
      showToast(err?.message || '切换开关失败', 'error');
      return false;
    }
  };

  const handleInitAssetTable = async () => {
    setSaving(true);
    try {
      const res = await bitableService.ensureAssetSchema();
      setHasAssetTable(res.hasAssetTable);
      setMissingAssetColumns(res.missingAssetColumns || []);
      const list = await bitableService.listAssets();
      setAssets(list);
      showToast('资产映射表已初始化');
    } catch (err) {
      showToast(`初始化失败：${err?.message || '请检查表格编辑权限'}`, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAsset = async (payload) => {
    setSaving(true);
    try {
      const saved = await bitableService.saveAsset(payload);
      let boundBack = false;
      if (payload.linkedTaskId && saved?.assetId) {
        await bitableService.bindTaskAsset(payload.linkedTaskId, saved.assetId);
        boundBack = true;
      }
      const [assetList, taskList] = await Promise.all([
        bitableService.listAssets(),
        boundBack ? bitableService.listTasks() : Promise.resolve(null),
      ]);
      setAssets(assetList);
      if (taskList) setTasks(taskList);
      showToast(
        boundBack
          ? '资产已保存，并自动绑定至对应定时任务'
          : payload.id
          ? '资产映射已更新'
          : '已新增资产映射'
      );
      return true;
    } catch (err) {
      showToast(`保存失败：${err?.message || '未知错误'}`, 'error');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleToggleAsset = async (rec) => {
    try {
      await bitableService.toggleAssetEnabled(rec.id, !rec.enabled);
      setAssets((prev) =>
        prev.map((a) => (a.id === rec.id ? { ...a, enabled: !a.enabled } : a))
      );
    } catch (err) {
      showToast(`状态更新失败：${err?.message || '未知错误'}`, 'error');
    }
  };

  const handleDeleteAsset = async (rec) => {
    try {
      await bitableService.deleteAsset(rec.id);
      setAssets((prev) => prev.filter((a) => a.id !== rec.id));
      showToast('资产映射已删除');
    } catch (err) {
      showToast(`删除失败：${err?.message || '未知错误'}`, 'error');
    }
  };

  const handleSelectAssetInTask = (assetId) => {
    setSelectedAssetId(assetId);
    const asset = assetMapById.get(assetId);
    if (!asset) return;
    // 自动把资产里的 4 个业务展示名回填到对应层级字段
    const byColName = {
      广告户: asset.advertiser_name,
      站点: asset.region,
      广告组: asset.campaign_name,
      商品: asset.product_name,
    };
    const fallbackOrder = [
      asset.advertiser_name,
      asset.region,
      asset.campaign_name,
      asset.product_name,
    ];
    setFormValues((prev) => {
      const next = { ...prev };
      hierarchyFields.forEach((hf, idx) => {
        const mapped = byColName[hf.name] ?? fallbackOrder[idx];
        if (mapped) next[hf.field_id] = mapped;
      });
      return next;
    });
  };

  // ==================== 定时编排列表与表单 ====================

  const filterFields = useMemo(() => {
    if (hierarchyFields.length <= 1) return hierarchyFields;
    return hierarchyFields.slice(0, hierarchyFields.length - 1);
  }, [hierarchyFields]);

  const getFilterOptionsFor = (fieldIndex) => {
    const field = filterFields[fieldIndex];
    if (!field) return [];
    const scoped = tasks.filter((t) => {
      for (let i = 0; i < fieldIndex; i++) {
        const pf = filterFields[i];
        const fVal = filters[pf.field_id];
        if (fVal && t.hierarchy_values?.[pf.field_id] !== fVal) return false;
      }
      return true;
    });
    return Array.from(
      new Set(scoped.map((t) => t.hierarchy_values?.[field.field_id]).filter(Boolean))
    );
  };

  const setFilterAt = (fieldIndex, value) => {
    setFilters((prev) => {
      const next = { ...prev, [filterFields[fieldIndex].field_id]: value };
      for (let i = fieldIndex + 1; i < filterFields.length; i++) {
        next[filterFields[i].field_id] = '';
      }
      return next;
    });
  };

  const hasActiveFilter = useMemo(
    () => Boolean(searchText.trim()) || Object.values(filters).some(Boolean),
    [filters, searchText]
  );

  const resetFilters = () => {
    setFilters({});
    setSearchText('');
  };

  const filteredTasks = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return tasks.filter((t) => {
      for (const f of filterFields) {
        const fVal = filters[f.field_id];
        if (fVal && t.hierarchy_values?.[f.field_id] !== fVal) return false;
      }
      if (q) {
        const ruleName = ruleMapById.get(t.rule_set_id)?.name || t.rule_set_name || '';
        const hay = [
          ...hierarchyFields.map((hf) => t.hierarchy_values?.[hf.field_id] || ''),
          ruleName,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [tasks, filters, filterFields, hierarchyFields, ruleMapById, searchText]);

  const enabledCount = useMemo(
    () => filteredTasks.filter((t) => t.enabled).length,
    [filteredTasks]
  );

  const toggleTaskExpand = (id) => {
    setExpandedTaskMap((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const allTasksExpanded = useMemo(
    () => filteredTasks.length > 0 && filteredTasks.every((t) => Boolean(expandedTaskMap[t.id])),
    [filteredTasks, expandedTaskMap]
  );

  const handleToggleExpandAllTasks = () => {
    if (allTasksExpanded) {
      setExpandedTaskMap({});
    } else {
      const next = {};
      filteredTasks.forEach((t) => {
        next[t.id] = true;
      });
      setExpandedTaskMap(next);
    }
  };

  const getFormOptionsFor = (fieldIndex) => {
    const field = hierarchyFields[fieldIndex];
    if (!field) return [];
    const scoped = tasks.filter((t) => {
      for (let i = 0; i < fieldIndex; i++) {
        const pf = hierarchyFields[i];
        const cur = (formValues[pf.field_id] || '').trim();
        if (cur && t.hierarchy_values?.[pf.field_id] !== cur) return false;
      }
      return true;
    });
    return [
      ...scoped.map((t) => t.hierarchy_values?.[field.field_id]),
      ...tasks.map((t) => t.hierarchy_values?.[field.field_id]),
    ];
  };

  const currentSchedule = useMemo(
    () =>
      scheduleType === 'daily'
        ? { schedule_type: 'daily', time_slots: dailySlots }
        : { schedule_type: 'date_ranges', date_ranges: dateRanges },
    [scheduleType, dailySlots, dateRanges]
  );

  const validation = useMemo(() => validateScheduleConfig(currentSchedule), [currentSchedule]);

  const duplicateTask = useMemo(() => {
    if (hierarchyFields.length === 0) return null;
    const allFilled = hierarchyFields.every((f) => (formValues[f.field_id] || '').trim());
    if (!allFilled) return null;
    return (
      tasks.find(
        (t) =>
          t.id !== editingId &&
          hierarchyFields.every(
            (f) => (t.hierarchy_values?.[f.field_id] || '') === (formValues[f.field_id] || '').trim()
          )
      ) || null
    );
  }, [tasks, editingId, hierarchyFields, formValues]);

  const openCreateForm = () => {
    setEditingId(null);
    const initialVals = {};
    hierarchyFields.forEach((f) => {
      initialVals[f.field_id] = filters[f.field_id] || '';
    });
    setFormValues(initialVals);
    setSelectedRuleId(rules.find((r) => r.enabled)?.rule_set_id || '');
    setSelectedAssetId('');
    setEnabled(true);
    setScheduleType('daily');
    setDailySlots([makeEmptySlot('07:00', '10:00', 10)]);
    setDateRanges([makeEmptyDateRange([])]);
    setView('form');
  };

  const openEditForm = (task, asCopy = false) => {
    setEditingId(asCopy ? null : task.id);
    const initialVals = {};
    hierarchyFields.forEach((f, idx) => {
      const isLast = idx === hierarchyFields.length - 1;
      initialVals[f.field_id] = asCopy && isLast ? '' : task.hierarchy_values?.[f.field_id] || '';
    });
    setFormValues(initialVals);
    setSelectedRuleId(task.rule_set_id || '');
    setSelectedAssetId(asCopy ? '' : task.asset_id || '');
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

  const addDateRange = () => setDateRanges((prev) => [...prev, makeEmptyDateRange(prev)]);
  const updateDateRange = (rangeId, patch) =>
    setDateRanges((prev) => prev.map((r) => (r.id === rangeId ? { ...r, ...patch } : r)));
  const removeDateRange = (rangeId) =>
    setDateRanges((prev) => prev.filter((r) => r.id !== rangeId));

  const addRangeSlot = (rangeId) =>
    setDateRanges((prev) =>
      prev.map((r) =>
        r.id === rangeId
          ? { ...r, time_slots: [...r.time_slots, makeNextSlotFrom(r.time_slots)] }
          : r
      )
    );
  const updateRangeSlot = (rangeId, slotId, patch) =>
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
  const removeRangeSlot = (rangeId, slotId) =>
    setDateRanges((prev) =>
      prev.map((r) =>
        r.id === rangeId ? { ...r, time_slots: r.time_slots.filter((s) => s.id !== slotId) } : r
      )
    );

  const handleSaveTask = async (e) => {
    e.preventDefault();
    const missingField = hierarchyFields.find((f) => !(formValues[f.field_id] || '').trim());
    if (missingField) {
      showToast(`请填写「${missingField.name}」`, 'error');
      return;
    }
    if (duplicateTask) {
      showToast('该层级组合已存在任务，请直接编辑原记录避免重复', 'error');
      return;
    }
    if (!validation.valid) {
      showToast(validation.errors[0], 'error');
      return;
    }

    const cleanHierarchyValues = {};
    hierarchyFields.forEach((f) => {
      cleanHierarchyValues[f.field_id] = (formValues[f.field_id] || '').trim();
    });
    const matchedRule = ruleMapById.get(selectedRuleId);

    setSaving(true);
    try {
      await bitableService.saveTask({
        id: editingId,
        hierarchy_values: cleanHierarchyValues,
        asset_id: selectedAssetId || '',
        rule_set_id: selectedRuleId || '',
        rule_set_name: matchedRule?.name || '',
        enabled,
        schedule: validation.normalized,
      });
      await loadAllData(false);
      setView('list');
      showToast(editingId ? '已更新并同步至飞书表格' : '已新增并同步至飞书表格');
    } catch (err) {
      showToast(`保存失败：${err?.message || '未知错误'}`, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleTask = async (task) => {
    try {
      await bitableService.toggleTaskEnabled(task.id, !task.enabled);
      setTasks((prev) =>
        prev.map((t) => (t.id === task.id ? { ...t, enabled: !t.enabled } : t))
      );
    } catch (err) {
      showToast(`状态更新失败：${err?.message || '未知错误'}`, 'error');
    }
  };

  const handleDeleteTask = async (task) => {
    const label = hierarchyFields
      .map((f) => task.hierarchy_values?.[f.field_id])
      .filter(Boolean)
      .join(' / ');
    if (!window.confirm(`确认删除「${label}」的定时编排？`)) return;
    try {
      await bitableService.deleteTask(task.id);
      setTasks((prev) => prev.filter((t) => t.id !== task.id));
      showToast('已从表格删除');
    } catch (err) {
      showToast(`删除失败：${err?.message || '未知错误'}`, 'error');
    }
  };

  const exportJsonText = useMemo(() => {
    if (activeTab === 'assets') {
      return JSON.stringify(assets, null, 2);
    }
    if (activeTab === 'rules') {
      return JSON.stringify(
        rules.map((r) => ({
          record_id: r.id,
          enabled: r.enabled,
          ...(r.config || {}),
        })),
        null,
        2
      );
    }
    return JSON.stringify(buildExportPayload(tasks, hierarchyFields), null, 2);
  }, [activeTab, tasks, rules, assets, hierarchyFields]);

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(exportJsonText);
      setCopiedJson(true);
      setTimeout(() => setCopiedJson(false), 1800);
    } catch {
      showToast('复制失败，请手动全选复制', 'error');
    }
  };

  const searchPlaceholder = useMemo(() => {
    const names = hierarchyFields.map((f) => f.name).join(' / ');
    return names ? `检索 ${names} 或关联策略...` : '检索任务...';
  }, [hierarchyFields]);

  const selectedRuleObj = ruleMapById.get(selectedRuleId);
  const selectedAssetObj = assetMapById.get(selectedAssetId);

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-left">
          {activeTab === 'tasks' && view === 'form' ? (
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
              <h1 className="topbar-title">广告自动化编排</h1>
              <span className={`sync-badge ${mode === 'feishu' ? 'is-feishu' : 'is-local'}`}>
                <i className="sync-dot" />
                {mode === 'feishu' ? '已连接飞书' : mode === 'local' ? '本地预览' : '连接中'}
              </span>
            </div>
            <div className="topbar-sub">
              {isAdmin ? '北京时间 (UTC+8) · 编排 / 策略 / 资产映射' : '北京时间 (UTC+8) · 编排 / 执行策略'}
            </div>
          </div>
        </div>

        <div className="topbar-actions">
          {activeTab === 'tasks' && isOwner && missingSystemColumns.length === 0 && (
            <button
              type="button"
              className="icon-btn"
              title="字段编排管理（仅创建者可见）"
              onClick={() => setShowFieldModal(true)}
            >
              <Settings2 size={15} />
            </button>
          )}
          {isAdmin && (
            <button
              type="button"
              className="icon-btn"
              title={activeTab === 'assets' ? '预览资产映射 JSON' : activeTab === 'rules' ? '预览策略 JSON' : '预览定时编排 JSON'}
              onClick={() => setShowJsonModal(true)}
            >
              <Code2 size={15} />
            </button>
          )}
          <button
            type="button"
            className="icon-btn"
            title="刷新同步"
            onClick={() => loadAllData(true)}
            disabled={loading}
          >
            <RefreshCw size={15} className={loading ? 'spin' : ''} />
          </button>
        </div>
      </header>

      {/* 顶部 Tab 导航（资产映射仅管理员可见） */}
      <nav className="nav-tabs-bar">
        <button
          type="button"
          className={`nav-tab-btn ${activeTab === 'tasks' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('tasks')}
        >
          <Clock size={14} />
          <span>定时编排</span>
          <em className="nav-count">{tasks.length}</em>
        </button>
        <button
          type="button"
          className={`nav-tab-btn ${activeTab === 'rules' ? 'is-active' : ''}`}
          onClick={() => {
            setActiveTab('rules');
            setView('list');
          }}
        >
          <Sliders size={14} />
          <span>执行策略</span>
          <em className="nav-count">{rules.length}</em>
        </button>
        {isAdmin && (
          <button
            type="button"
            className={`nav-tab-btn ${activeTab === 'assets' ? 'is-active' : ''}`}
            onClick={() => {
              setActiveTab('assets');
              setView('list');
            }}
          >
            <KeyRound size={14} />
            <span>资产映射</span>
            <em className="nav-count">{assets.length}</em>
          </button>
        )}
      </nav>

      {toast && (
        <div className={`toast ${toast.type === 'error' ? 'is-error' : 'is-success'}`}>
          {toast.type === 'error' ? <AlertCircle size={14} /> : <Check size={14} />}
          <span>{toast.text}</span>
        </div>
      )}

      {activeTab === 'assets' && isAdmin ? (
        <AssetMappingView
          assets={assets}
          tasks={tasks}
          isAdmin={isAdmin}
          hierarchyFields={hierarchyFields}
          hasAssetTable={hasAssetTable}
          missingAssetColumns={missingAssetColumns}
          loading={loading}
          saving={saving}
          onInitAssetTable={handleInitAssetTable}
          onSaveAsset={handleSaveAsset}
          onToggleAsset={handleToggleAsset}
          onDeleteAsset={handleDeleteAsset}
        />
      ) : activeTab === 'rules' ? (
        <RuleEngineView
          rules={rules}
          tasks={tasks}
          isAdmin={isAdmin}
          missingRuleColumns={missingRuleColumns}
          hasRuleTable={hasRuleTable}
          loading={loading}
          saving={saving}
          onInitRuleTable={handleInitRuleTable}
          onSaveRule={handleSaveRule}
          onToggleRule={handleToggleRule}
          onDeleteRule={handleDeleteRule}
          onQuickRenameRule={handleQuickRenameRule}
          onQuickToggleRuleSwitch={handleQuickToggleRuleSwitch}
        />
      ) : missingSystemColumns.length > 0 ? (
        <main className="main-content">
          <div className="init-card">
            <div className="init-icon">
              <Database size={22} />
            </div>
            <h2>初始化「定时编排」表字段</h2>
            <p className="muted">
              将自动补齐系统必需列（业务层级列初始化后可由创建者随时自由改名或增删）：
            </p>
            <div className="col-tags">
              {[...DEFAULT_HIERARCHY_NAMES, ...SYSTEM_COLUMNS.map((c) => c.name)].map((name) => (
                <span key={name} className="col-tag is-missing">
                  {name}
                </span>
              ))}
            </div>
            <button
              type="button"
              className="btn-primary full-width"
              onClick={handleInitTaskSchema}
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
            {filteredTasks.length > 0 && (
              <button
                type="button"
                className="btn-secondary sm"
                onClick={handleToggleExpandAllTasks}
                title={allTasksExpanded ? '收起全部任务' : '展开全部任务'}
              >
                {allTasksExpanded ? <ChevronsDownUp size={13} /> : <ChevronsUpDown size={13} />}
                {allTasksExpanded ? '收起' : '展开'}
              </button>
            )}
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
                placeholder={searchPlaceholder}
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
              />
              {searchText && (
                <button type="button" className="clear-x" onClick={() => setSearchText('')}>
                  <X size={13} />
                </button>
              )}
            </div>

            {filterFields.length > 0 && (
              <div className="filter-row">
                {filterFields.map((f, idx) => (
                  <div key={f.field_id} className="select-wrap">
                    <select
                      className={filters[f.field_id] ? 'has-val' : ''}
                      value={filters[f.field_id] || ''}
                      onChange={(e) => setFilterAt(idx, e.target.value)}
                    >
                      <option value="">全部{f.name}</option>
                      {getFilterOptionsFor(idx).map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
                {hasActiveFilter && (
                  <button type="button" className="reset-btn" onClick={resetFilters} title="清空筛选">
                    <RotateCcw size={13} />
                  </button>
                )}
              </div>
            )}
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
                const lastField = hierarchyFields[hierarchyFields.length - 1];
                const parentFields = hierarchyFields.slice(0, Math.max(hierarchyFields.length - 1, 0));
                const mainTitle = lastField
                  ? task.hierarchy_values?.[lastField.field_id] || '未命名'
                  : '未命名';
                const liveRule = ruleMapById.get(task.rule_set_id);
                const displayRuleName = liveRule?.name || task.rule_set_name;
                const liveAsset = assetMapById.get(task.asset_id);
                const assetDisplayName = liveAsset ? formatAssetDisplayName(liveAsset) : '';
                const isExpanded = Boolean(expandedTaskMap[task.id]);
                const ruleSw = liveRule ? resolveModuleSwitches(liveRule.config || {}) : null;
                const ruleBadges = ruleSw
                  ? [
                      { key: 'ex', label: '排', on: ruleSw.exclude_enabled, cls: 'is-exclude' },
                      { key: 'pb', label: '加', on: ruleSw.pullback_enabled, cls: 'is-pullback' },
                      { key: 'nr', label: '次', on: ruleSw.next_day_restore_enabled, cls: 'is-restore' },
                      { key: 'bs', label: '热', on: ruleSw.boost_start_enabled, cls: 'is-boost-start' },
                      { key: 'be', label: '停', on: ruleSw.boost_stop_enabled, cls: 'is-boost-stop' },
                    ]
                  : [];

                return (
                  <article
                    key={task.id}
                    className={`task-card strategy-card ${!task.enabled ? 'is-disabled' : ''} ${
                      isExpanded ? 'is-expanded' : 'is-collapsed'
                    }`}
                  >
                    <div className="task-accent" />
                    <div className="task-body strategy-card-body">
                      <div
                        className="strategy-collapse-head"
                        onClick={() => toggleTaskExpand(task.id)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            toggleTaskExpand(task.id);
                          }
                        }}
                      >
                        <span className="collapse-chevron">
                          {isExpanded ? <ChevronDown size={17} /> : <ChevronRight size={17} />}
                        </span>
                        <div className="task-collapse-title-group">
                          <span className="strategy-collapse-title">{mainTitle}</span>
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

                        <div className="collapse-head-right" onClick={(e) => e.stopPropagation()}>
                          <span
                            className="head-updated-time mono-num"
                            title={`更新于 ${task.updated_at || '—'}`}
                          >
                            {formatCompactUpdatedAt(task.updated_at)}
                          </span>
                          <button
                            type="button"
                            className="head-edit-btn"
                            onClick={(e) => {
                              e.stopPropagation();
                              openEditForm(task, false);
                            }}
                          >
                            <Edit3 size={12} /> 编辑
                          </button>
                          {ruleBadges.length > 0 && (
                            <span
                              className="switch-mini-pills"
                              title={`关联策略「${displayRuleName}」开关状态：排除 / 盘中加入 / 次日拉回 / 开启加热 / 停止加热`}
                            >
                              {ruleBadges.map((b) => (
                                <span
                                  key={b.key}
                                  className={`switch-mini-pill ${b.on ? `is-on ${b.cls}` : 'is-off'}`}
                                >
                                  {b.label}
                                </span>
                              ))}
                            </span>
                          )}
                          <label className="switch">
                            <input
                              type="checkbox"
                              checked={Boolean(task.enabled)}
                              onChange={() => handleToggleTask(task)}
                            />
                            <span className="slider" />
                          </label>
                        </div>
                      </div>

                      {isExpanded && (
                        <div className="strategy-expand-body">
                          {parentFields.length > 0 && (
                            <div className="task-path">
                              {parentFields.map((pf, idx) => (
                                <React.Fragment key={pf.field_id}>
                                  {idx > 0 && <span className="path-sep">/</span>}
                                  <span className="path-chip" title={pf.name}>
                                    {task.hierarchy_values?.[pf.field_id] || '—'}
                                  </span>
                                </React.Fragment>
                              ))}
                            </div>
                          )}

                          <div className="bound-bars-stack">
                            {isAdmin && (
                              <div
                                className={`bound-rule-bar ${liveAsset ? 'is-asset-bound' : 'is-unbound'}`}
                                title={
                                  liveAsset
                                    ? `${liveAsset.asset_id} | camp: ${liveAsset.campaign_id} | spu: ${liveAsset.spu_id}`
                                    : ''
                                }
                              >
                                <KeyRound size={12} />
                                <span>
                                  {liveAsset
                                    ? `已绑定资产：${assetDisplayName || liveAsset.product_name || '未命名资产'}${
                                        liveAsset.remark ? `（${liveAsset.remark}）` : ''
                                      }`
                                    : task.asset_id
                                    ? '已绑定资产（待同步资产名称）'
                                    : '未绑定资产（点击编辑关联）'}
                                </span>
                              </div>
                            )}
                            <div className={`bound-rule-bar ${displayRuleName ? '' : 'is-unbound'}`}>
                              <Link2 size={12} />
                              <span>
                                {displayRuleName
                                  ? `执行策略：${displayRuleName}`
                                  : '未关联执行策略（点击编辑选择）'}
                              </span>
                            </div>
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
                              {isAdmin && (
                                <button
                                  type="button"
                                  className="text-btn is-danger"
                                  onClick={() => handleDeleteTask(task)}
                                >
                                  <Trash2 size={13} />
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
      ) : (
        <form className="editor-shell" onSubmit={handleSaveTask}>
          <div className="main-content editor-scroll">
            <section className="step-card">
              <div className="step-head">
                <div className="step-head-left">
                  <span className="step-num">01</span>
                  <div>
                    <div className="section-title">投放对象层级</div>
                    <div className="section-hint">字段与飞书表实时绑定，下拉联想或直接输入新项</div>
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

              {isAdmin && (
                <div className="asset-bind-box">
                  <div className="asset-bind-head">
                    <label className="field-label" style={{ marginBottom: 0 }}>
                      关联资产映射（仅管理员可见：选中后自动填充下方名称并绑定 TikTok ID）
                    </label>
                    <button
                      type="button"
                      className="text-btn"
                      onClick={() => setActiveTab('assets')}
                    >
                      <KeyRound size={12} /> 管理资产
                    </button>
                  </div>
                  <div className="select-wrap">
                    <select
                      value={selectedAssetId}
                      onChange={(e) => handleSelectAssetInTask(e.target.value)}
                    >
                      <option value="">暂不绑定资产（仅手填业务名）</option>
                      {assets.map((a) => (
                        <option key={a.id} value={a.asset_id}>
                          {formatAssetDisplayName(a)}
                          {a.remark ? `（${a.remark}）` : ''}
                          {a.enabled ? '' : '（已停用）'}
                        </option>
                      ))}
                    </select>
                  </div>
                  {selectedAssetObj && (
                    <div className="bound-asset-preview mono-num">
                      adv: {selectedAssetObj.advertiser_id} · store: {selectedAssetObj.store_id} · camp: {selectedAssetObj.campaign_id} · spu: {selectedAssetObj.spu_id}
                      {selectedAssetObj.feishu_chat_id ? ` · 群: ${selectedAssetObj.feishu_chat_id}` : ''}
                    </div>
                  )}
                </div>
              )}

              <div className="grid-2">
                {hierarchyFields.map((hf, idx) => (
                  <ComboInput
                    key={hf.field_id}
                    label={hf.name}
                    required
                    value={formValues[hf.field_id] || ''}
                    onChange={(val) =>
                      setFormValues((prev) => ({ ...prev, [hf.field_id]: val }))
                    }
                    options={getFormOptionsFor(idx)}
                    placeholder={`选择或输入${hf.name}`}
                  />
                ))}
              </div>

              {duplicateTask && (
                <div className="inline-alert is-warn">
                  <AlertCircle size={14} />
                  <span>
                    该层级组合已存在记录。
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

            {/* Step 02: 关联执行策略 */}
            <section className="step-card">
              <div className="step-head">
                <div className="step-head-left">
                  <span className="step-num">02</span>
                  <div>
                    <div className="section-title">关联执行策略</div>
                    <div className="section-hint">从「执行策略」中选择 1 套策略绑定到此任务</div>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn-secondary sm"
                  onClick={() => setActiveTab('rules')}
                >
                  <Sliders size={13} /> 管理策略
                </button>
              </div>

              <div className="select-wrap">
                <select
                  className={selectedRuleId ? 'has-val' : ''}
                  value={selectedRuleId}
                  onChange={(e) => setSelectedRuleId(e.target.value)}
                >
                  <option value="">暂不关联策略</option>
                  {rules.map((r) => (
                    <option key={r.rule_set_id} value={r.rule_set_id}>
                      {r.name} {!r.enabled ? '(已暂停)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              {selectedRuleObj && (
                <div className="selected-rule-preview">
                  <div className="selected-rule-meta mono-num">
                    每日排除上限{' '}
                    {selectedRuleObj.config?.global_params?.daily_exclude_limit ?? '不限制'}
                    {selectedRuleObj.config?.global_params?.daily_exclude_limit ? '条' : ''}
                  </div>
                  <div className="selected-rule-summary">{selectedRuleObj.summary}</div>
                </div>
              )}
            </section>

            {/* Step 03: 执行日设置 */}
            <section className="step-card">
              <div className="step-head">
                <div className="step-head-left">
                  <span className="step-num">03</span>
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
                    if (dateRanges.length === 0) setDateRanges([makeEmptyDateRange([])]);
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

            {/* Step 04: 时段与频率 */}
            <section className="step-card">
              <div className="step-head">
                <div className="step-head-left">
                  <span className="step-num">04</span>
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

      {showFieldModal && (
        <FieldConfigModal
          hierarchyFields={hierarchyFields}
          allTextFields={allTextFields}
          saving={saving}
          onSave={handleSaveFieldConfig}
          onClose={() => setShowFieldModal(false)}
        />
      )}

      {showJsonModal && (
        <div className="modal-mask" onClick={() => setShowJsonModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <span>{activeTab === 'assets' ? '资产映射 JSON 预览' : activeTab === 'rules' ? '执行策略 JSON 预览' : '定时编排 JSON 预览'}</span>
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

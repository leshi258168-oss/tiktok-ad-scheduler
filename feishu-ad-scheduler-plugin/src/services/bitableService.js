import { bitable, FieldType } from '@lark-base-open/js-sdk';
import {
  formatBeijingNow,
  formatScheduleSummary,
  safeParseScheduleJson,
  uid,
} from '../utils/scheduleValidator.js';

export const SYSTEM_COLUMNS = [
  { key: 'enabled', name: '启用状态', type: FieldType.Checkbox },
  { key: 'summary', name: '时段可读摘要', type: FieldType.Text },
  { key: 'slots_json', name: '时段配置JSON', type: FieldType.Text },
  { key: 'updated_at', name: '更新时间', type: FieldType.Text },
];

export const DEFAULT_HIERARCHY_NAMES = ['广告户', '站点', '广告组', '商品'];
const CONFIG_TABLE_NAME = '_编排配置';
const CONFIG_KEY_PREFIX = 'schema_v1_';

const LOCAL_TASKS_KEY = 'feishu_ad_scheduler_tasks_v4';
const LOCAL_CONFIG_KEY = 'feishu_ad_scheduler_config_v4';

const DEMO_CONFIG = {
  owner_user_id: 'local_owner',
  hierarchy_fields: [
    { field_id: 'fld_demo_1', name: '广告户' },
    { field_id: 'fld_demo_2', name: '站点' },
    { field_id: 'fld_demo_3', name: '广告组' },
    { field_id: 'fld_demo_4', name: '商品' },
  ],
};

const DEMO_SEED_TASKS = [
  {
    id: 'demo_rec_01',
    hierarchy_values: {
      fld_demo_1: '吸尘器',
      fld_demo_2: '美国',
      fld_demo_3: '链接1-26.8.31',
      fld_demo_4: 'SKU-10086',
    },
    enabled: true,
    schedule: {
      schedule_type: 'daily',
      time_slots: [
        { id: 'd1', start_time: '07:00', end_time: '10:00', interval_minutes: 10 },
        { id: 'd2', start_time: '12:00', end_time: '14:00', interval_minutes: 20 },
      ],
      date_ranges: [],
    },
    summary: '[每天] 07:00-10:00(10m) | 12:00-14:00(20m)',
    updated_at: '2026-12-14 09:30:00',
  },
];

function extractText(val) {
  if (val === null || val === undefined) return '';
  if (typeof val === 'string') return val.trim();
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  if (Array.isArray(val)) {
    return val
      .map((seg) => {
        if (typeof seg === 'string') return seg;
        if (seg && typeof seg === 'object') return seg.text ?? seg.name ?? '';
        return '';
      })
      .join('')
      .trim();
  }
  if (typeof val === 'object') {
    return String(val.text ?? val.name ?? '').trim();
  }
  return '';
}

function withTimeout(promise, ms = 2500) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error('TIMEOUT')), ms)),
  ]);
}

function serializeCleanSchedule(schedule) {
  if (schedule.schedule_type === 'date_ranges') {
    return {
      schedule_type: 'date_ranges',
      date_ranges: (schedule.date_ranges || []).map((r) => ({
        start_date: r.start_date,
        end_date: r.end_date,
        time_slots: (r.time_slots || []).map((s) => ({
          start_time: s.start_time,
          end_time: s.end_time,
          interval_minutes: Number(s.interval_minutes),
        })),
      })),
    };
  }
  return {
    schedule_type: 'daily',
    time_slots: (schedule.time_slots || []).map((s) => ({
      start_time: s.start_time,
      end_time: s.end_time,
      interval_minutes: Number(s.interval_minutes),
    })),
  };
}

class BitableService {
  constructor() {
    this.mode = 'unknown';
    this.table = null;
    this.tableId = '';
    this.currentUserId = '';
    this.ownerUserId = '';
    this.systemFieldMap = {}; // key -> FieldMeta
    this.hierarchyFields = []; // [{ field_id, name, type }]
    this.allTextFields = []; // 当前表中所有可选的非系统文本列
  }

  isOwner() {
    if (this.mode === 'local') return true;
    if (!this.ownerUserId) return true;
    return Boolean(this.currentUserId && this.currentUserId === this.ownerUserId);
  }

  async init() {
    try {
      const table = await withTimeout(bitable.base.getActiveTable(), 2500);
      if (table) {
        this.mode = 'feishu';
        this.table = table;
        this.tableId = table.id || (await bitable.base.getSelection())?.tableId || 'default';
        try {
          this.currentUserId = (await bitable.bridge.getUserId()) || '';
        } catch {
          this.currentUserId = '';
        }
        const status = await this.reloadSchema();
        return {
          mode: 'feishu',
          ...status,
        };
      }
    } catch {
      // 非飞书环境降级为本地演示
    }

    this.mode = 'local';
    this.currentUserId = 'local_owner';
    if (!localStorage.getItem(LOCAL_CONFIG_KEY)) {
      localStorage.setItem(LOCAL_CONFIG_KEY, JSON.stringify(DEMO_CONFIG));
    }
    if (!localStorage.getItem(LOCAL_TASKS_KEY)) {
      localStorage.setItem(LOCAL_TASKS_KEY, JSON.stringify(DEMO_SEED_TASKS));
    }
    const cfg = JSON.parse(localStorage.getItem(LOCAL_CONFIG_KEY));
    this.ownerUserId = cfg.owner_user_id;
    this.hierarchyFields = cfg.hierarchy_fields;
    this.allTextFields = cfg.hierarchy_fields;
    return {
      mode: 'local',
      missingSystemColumns: [],
      hierarchyFields: this.hierarchyFields,
      allTextFields: this.allTextFields,
      isOwner: true,
      currentUserId: this.currentUserId,
      ownerUserId: this.ownerUserId,
    };
  }

  async _getOrCreateConfigTable(createIfMissing = false) {
    const tables = await bitable.base.getTableList();
    for (const t of tables) {
      const name = await t.getName();
      if (name === CONFIG_TABLE_NAME) {
        return t;
      }
    }
    if (!createIfMissing) return null;

    const { tableId } = await bitable.base.addTable({
      name: CONFIG_TABLE_NAME,
      fields: [
        { type: FieldType.Text, name: '配置键' },
        { type: FieldType.Text, name: '配置值' },
      ],
    });
    return await bitable.base.getTableById(tableId);
  }

  async _readSavedConfig() {
    try {
      const cfgTable = await this._getOrCreateConfigTable(false);
      if (!cfgTable) return null;
      const metas = await cfgTable.getFieldMetaList();
      const keyField = metas.find((m) => m.name === '配置键') || metas[0];
      const valField = metas.find((m) => m.name === '配置值') || metas[1];
      if (!keyField || !valField) return null;

      const configKey = `${CONFIG_KEY_PREFIX}${this.tableId}`;
      const res = await cfgTable.getRecords({ pageSize: 200 });
      for (const rec of res?.records || []) {
        const k = extractText(rec.fields?.[keyField.id]);
        if (k === configKey) {
          const raw = extractText(rec.fields?.[valField.id]);
          if (raw) return JSON.parse(raw);
        }
      }
    } catch {
      return null;
    }
    return null;
  }

  async _writeSavedConfig(configObj) {
    if (this.mode === 'local') {
      localStorage.setItem(LOCAL_CONFIG_KEY, JSON.stringify(configObj));
      return;
    }
    const cfgTable = await this._getOrCreateConfigTable(true);
    const metas = await cfgTable.getFieldMetaList();
    let keyField = metas.find((m) => m.name === '配置键') || metas[0];
    let valField = metas.find((m) => m.name === '配置值') || metas[1];
    if (!valField) {
      const newId = await cfgTable.addField({ type: FieldType.Text, name: '配置值' });
      valField = { id: newId, type: FieldType.Text, name: '配置值' };
    }

    const configKey = `${CONFIG_KEY_PREFIX}${this.tableId}`;
    const serialized = JSON.stringify(configObj);
    const res = await cfgTable.getRecords({ pageSize: 200 });
    let existingRecordId = null;
    for (const rec of res?.records || []) {
      if (extractText(rec.fields?.[keyField.id]) === configKey) {
        existingRecordId = rec.recordId;
        break;
      }
    }

    const fields = {
      [keyField.id]: [{ type: 'text', text: configKey }],
      [valField.id]: [{ type: 'text', text: serialized }],
    };

    if (existingRecordId) {
      await cfgTable.setRecord(existingRecordId, { fields });
    } else {
      await cfgTable.addRecord({ fields });
    }
  }

  async reloadSchema() {
    if (this.mode === 'local') {
      const cfg = JSON.parse(localStorage.getItem(LOCAL_CONFIG_KEY) || '{}');
      this.hierarchyFields = cfg.hierarchy_fields || DEMO_CONFIG.hierarchy_fields;
      this.allTextFields = this.hierarchyFields;
      return {
        missingSystemColumns: [],
        hierarchyFields: this.hierarchyFields,
        allTextFields: this.allTextFields,
        isOwner: true,
        currentUserId: this.currentUserId,
        ownerUserId: this.ownerUserId,
      };
    }

    const fieldMetaList = await this.table.getFieldMetaList();
    const byName = new Map(fieldMetaList.map((f) => [f.name.trim(), f]));
    const byId = new Map(fieldMetaList.map((f) => [f.id, f]));

    this.systemFieldMap = {};
    const missingSystemColumns = [];
    const systemFieldIds = new Set();

    for (const col of SYSTEM_COLUMNS) {
      const found = byName.get(col.name);
      if (found) {
        this.systemFieldMap[col.key] = found;
        systemFieldIds.add(found.id);
      } else {
        missingSystemColumns.push(col.name);
      }
    }

    // 所有可用于层级编排的非系统列（文本 / 单选等）
    const candidateFields = fieldMetaList.filter(
      (f) =>
        !systemFieldIds.has(f.id) &&
        (f.type === FieldType.Text || f.type === FieldType.SingleSelect)
    );
    this.allTextFields = candidateFields.map((f) => ({
      field_id: f.id,
      name: f.name,
      type: f.type,
      isPrimary: Boolean(f.isPrimary),
    }));

    // 读取已保存的 _编排配置
    const saved = await this._readSavedConfig();
    if (saved) {
      this.ownerUserId = saved.owner_user_id || this.currentUserId;
      // 按 field_id 实时映射飞书多维表格当前的列名（改名绝不掉线！）
      const resolved = [];
      for (const item of saved.hierarchy_fields || []) {
        const liveMeta = byId.get(item.field_id);
        if (liveMeta && !systemFieldIds.has(liveMeta.id)) {
          resolved.push({
            field_id: liveMeta.id,
            name: liveMeta.name,
            type: liveMeta.type,
          });
        }
      }
      this.hierarchyFields = resolved;
    } else {
      // 首次运行：自动识别表中已有的非系统列（排除默认空索引列「文本」），无缝兼容你已改名的「广告户」列
      const nonPrimary = candidateFields.filter((f) => !(f.isPrimary && f.name === '文本'));
      const autoList = (nonPrimary.length > 0 ? nonPrimary : candidateFields).map((f) => ({
        field_id: f.id,
        name: f.name,
        type: f.type,
      }));
      this.hierarchyFields = autoList;
      this.ownerUserId = this.currentUserId;

      if (missingSystemColumns.length === 0 && autoList.length > 0) {
        try {
          await this._writeSavedConfig({
            owner_user_id: this.ownerUserId,
            hierarchy_fields: autoList.map((f) => ({ field_id: f.field_id })),
          });
        } catch {
          // 忽略无权建配置表的情况
        }
      }
    }

    return {
      missingSystemColumns,
      hierarchyFields: this.hierarchyFields,
      allTextFields: this.allTextFields,
      isOwner: this.isOwner(),
      currentUserId: this.currentUserId,
      ownerUserId: this.ownerUserId,
    };
  }

  async ensureSchema() {
    if (this.mode !== 'feishu' || !this.table) return await this.reloadSchema();
    const fieldMetaList = await this.table.getFieldMetaList();
    const byName = new Map(fieldMetaList.map((f) => [f.name.trim(), f]));

    // 如果表里还没有业务层级列，自动创建默认 4 列
    const systemNames = new Set(SYSTEM_COLUMNS.map((c) => c.name));
    const existingBiz = fieldMetaList.filter(
      (f) => !systemNames.has(f.name.trim()) && !(f.isPrimary && f.name === '文本')
    );
    const createdBizIds = [];
    if (existingBiz.length === 0) {
      for (const name of DEFAULT_HIERARCHY_NAMES) {
        const fid = await this.table.addField({ type: FieldType.Text, name });
        createdBizIds.push({ field_id: fid });
      }
    } else {
      existingBiz.forEach((f) => createdBizIds.push({ field_id: f.id }));
    }

    for (const col of SYSTEM_COLUMNS) {
      if (!byName.has(col.name)) {
        await this.table.addField({ type: col.type, name: col.name });
      }
    }

    this.ownerUserId = this.ownerUserId || this.currentUserId;
    await this._writeSavedConfig({
      owner_user_id: this.ownerUserId,
      hierarchy_fields: createdBizIds,
    });

    return await this.reloadSchema();
  }

  /**
   * 仅创建者可调用：保存新的层级字段配置（支持重命名同步回飞书表头、新增列、调序、增删绑定）
   * items: [{ field_id: string | null, name: string }]
   */
  async saveHierarchyConfig(items) {
    if (!this.isOwner()) {
      throw new Error('仅表格创建者可修改编排字段配置');
    }
    const cleanItems = items
      .map((it) => ({ ...it, name: (it.name || '').trim() }))
      .filter((it) => it.name);
    if (cleanItems.length === 0) {
      throw new Error('至少需要保留 1 个层级字段');
    }

    if (this.mode === 'local') {
      const nextFields = cleanItems.map((it) => ({
        field_id: it.field_id || uid('fld'),
        name: it.name,
      }));
      await this._writeSavedConfig({
        owner_user_id: this.ownerUserId || 'local_owner',
        hierarchy_fields: nextFields,
      });
      return await this.reloadSchema();
    }

    const fieldMetaList = await this.table.getFieldMetaList();
    const byId = new Map(fieldMetaList.map((f) => [f.id, f]));
    const finalRefs = [];

    for (const it of cleanItems) {
      if (it.field_id && byId.has(it.field_id)) {
        const existing = byId.get(it.field_id);
        if (existing.name !== it.name) {
          await this.table.setField(it.field_id, { name: it.name });
        }
        finalRefs.push({ field_id: it.field_id });
      } else {
        // 如果飞书表里已有同名列则直接复用，否则新建
        const sameName = fieldMetaList.find((f) => f.name.trim() === it.name);
        if (sameName) {
          finalRefs.push({ field_id: sameName.id });
        } else {
          const newFieldId = await this.table.addField({
            type: FieldType.Text,
            name: it.name,
          });
          finalRefs.push({ field_id: newFieldId });
        }
      }
    }

    await this._writeSavedConfig({
      owner_user_id: this.ownerUserId || this.currentUserId,
      hierarchy_fields: finalRefs,
    });

    return await this.reloadSchema();
  }

  async listTasks() {
    if (this.mode === 'local') {
      try {
        const raw = localStorage.getItem(LOCAL_TASKS_KEY);
        return raw ? JSON.parse(raw) : [];
      } catch {
        return [];
      }
    }

    if (Object.keys(this.systemFieldMap).length < SYSTEM_COLUMNS.length) {
      return [];
    }

    const tasks = [];
    let pageToken = undefined;
    let hasMore = true;

    while (hasMore) {
      const res = await this.table.getRecords({ pageSize: 500, pageToken });
      const records = res?.records || [];
      for (const rec of records) {
        const fields = rec.fields || {};
        const hierarchy_values = {};
        let hasAnyBiz = false;

        for (const hf of this.hierarchyFields) {
          const v = extractText(fields[hf.field_id]);
          hierarchy_values[hf.field_id] = v;
          if (v) hasAnyBiz = true;
        }

        const slotsRaw = extractText(fields[this.systemFieldMap.slots_json.id]);
        const summary = extractText(fields[this.systemFieldMap.summary.id]);
        const updated_at = extractText(fields[this.systemFieldMap.updated_at.id]);
        const enabledVal = fields[this.systemFieldMap.enabled.id];

        if (!hasAnyBiz && !slotsRaw) continue;

        const schedule = safeParseScheduleJson(slotsRaw);
        tasks.push({
          id: rec.recordId,
          hierarchy_values,
          enabled: Boolean(enabledVal),
          schedule,
          summary: summary || formatScheduleSummary(schedule),
          updated_at,
        });
      }
      hasMore = Boolean(res?.hasMore && res?.pageToken);
      pageToken = res?.pageToken;
    }

    return tasks;
  }

  _buildFeishuFieldsPayload(task) {
    const cleanSchedule = serializeCleanSchedule(task.schedule);
    const summary = formatScheduleSummary(cleanSchedule);
    const nowStr = formatBeijingNow();

    const makeVal = (fieldType, str) => {
      if (fieldType === FieldType.Text) {
        return [{ type: 'text', text: String(str ?? '') }];
      }
      return String(str ?? '');
    };

    const payload = {
      [this.systemFieldMap.enabled.id]: Boolean(task.enabled),
      [this.systemFieldMap.summary.id]: makeVal(this.systemFieldMap.summary.type, summary),
      [this.systemFieldMap.slots_json.id]: makeVal(
        this.systemFieldMap.slots_json.type,
        JSON.stringify(cleanSchedule)
      ),
      [this.systemFieldMap.updated_at.id]: makeVal(this.systemFieldMap.updated_at.type, nowStr),
    };

    for (const hf of this.hierarchyFields) {
      const rawVal = (task.hierarchy_values && task.hierarchy_values[hf.field_id]) || '';
      payload[hf.field_id] = makeVal(hf.type, rawVal);
    }

    return payload;
  }

  async saveTask(task) {
    const cleanSchedule = serializeCleanSchedule(task.schedule);
    const summary = formatScheduleSummary(cleanSchedule);
    const nowStr = formatBeijingNow();

    if (this.mode === 'local') {
      const list = await this.listTasks();
      const hydrated = safeParseScheduleJson(JSON.stringify(cleanSchedule));
      if (task.id) {
        const updated = list.map((t) =>
          t.id === task.id
            ? { ...task, schedule: hydrated, summary, updated_at: nowStr }
            : t
        );
        localStorage.setItem(LOCAL_TASKS_KEY, JSON.stringify(updated));
        return task.id;
      } else {
        const newId = uid('local');
        const next = [
          { ...task, id: newId, schedule: hydrated, summary, updated_at: nowStr },
          ...list,
        ];
        localStorage.setItem(LOCAL_TASKS_KEY, JSON.stringify(next));
        return newId;
      }
    }

    const fields = this._buildFeishuFieldsPayload({ ...task, schedule: cleanSchedule });
    if (task.id) {
      await this.table.setRecord(task.id, { fields });
      return task.id;
    } else {
      return await this.table.addRecord({ fields });
    }
  }

  async toggleEnabled(recordId, enabled) {
    const nowStr = formatBeijingNow();
    if (this.mode === 'local') {
      const list = await this.listTasks();
      const updated = list.map((t) =>
        t.id === recordId ? { ...t, enabled: Boolean(enabled), updated_at: nowStr } : t
      );
      localStorage.setItem(LOCAL_TASKS_KEY, JSON.stringify(updated));
      return;
    }

    await this.table.setRecord(recordId, {
      fields: {
        [this.systemFieldMap.enabled.id]: Boolean(enabled),
        [this.systemFieldMap.updated_at.id]: [{ type: 'text', text: nowStr }],
      },
    });
  }

  async deleteTask(recordId) {
    if (this.mode === 'local') {
      const list = await this.listTasks();
      localStorage.setItem(
        LOCAL_TASKS_KEY,
        JSON.stringify(list.filter((t) => t.id !== recordId))
      );
      return;
    }
    await this.table.deleteRecord(recordId);
  }
}

export const bitableService = new BitableService();

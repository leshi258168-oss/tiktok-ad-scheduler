import { bitable, FieldType } from '@lark-base-open/js-sdk';
import {
  formatBeijingNow,
  formatTimeSlotsSummary,
  safeParseSlotsJson,
} from '../utils/scheduleValidator.js';

export const REQUIRED_COLUMNS = [
  { key: 'product', name: '产品', type: FieldType.Text },
  { key: 'site', name: '站点', type: FieldType.Text },
  { key: 'ad_group', name: '广告组', type: FieldType.Text },
  { key: 'item', name: '商品', type: FieldType.Text },
  { key: 'enabled', name: '启用状态', type: FieldType.Checkbox },
  { key: 'summary', name: '时段可读摘要', type: FieldType.Text },
  { key: 'slots_json', name: '时段配置JSON', type: FieldType.Text },
  { key: 'updated_at', name: '更新时间', type: FieldType.Text },
];

const LOCAL_STORAGE_KEY = 'feishu_ad_scheduler_preview_tasks_v1';

const DEMO_SEED_TASKS = [
  {
    id: 'demo_rec_01',
    product: '产品A',
    site: 'US',
    ad_group: '核心词精准组',
    item: 'SKU-10086',
    enabled: true,
    time_slots: [
      { id: 'd1', start_time: '07:00', end_time: '10:00', interval_minutes: 10 },
      { id: 'd2', start_time: '12:00', end_time: '14:00', interval_minutes: 20 },
    ],
    summary: '07:00-10:00(10m) | 12:00-14:00(20m)',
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

class BitableService {
  constructor() {
    this.mode = 'unknown'; // 'feishu' | 'local'
    this.table = null;
    this.fieldMap = {}; // key -> { id, type, name }
  }

  async init() {
    try {
      const table = await withTimeout(bitable.base.getActiveTable(), 2500);
      if (table) {
        this.mode = 'feishu';
        this.table = table;
        const missing = await this.inspectSchema();
        return { mode: 'feishu', missingColumns: missing };
      }
    } catch {
      // 非飞书宿主环境，降级为本地演示模式
    }
    this.mode = 'local';
    if (!localStorage.getItem(LOCAL_STORAGE_KEY)) {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(DEMO_SEED_TASKS));
    }
    return { mode: 'local', missingColumns: [] };
  }

  async inspectSchema() {
    if (this.mode !== 'feishu' || !this.table) return [];
    const fieldMetaList = await this.table.getFieldMetaList();
    const byName = new Map(fieldMetaList.map((f) => [f.name.trim(), f]));
    this.fieldMap = {};
    const missing = [];

    for (const col of REQUIRED_COLUMNS) {
      const found = byName.get(col.name);
      if (found) {
        this.fieldMap[col.key] = found;
      } else {
        missing.push(col.name);
      }
    }
    return missing;
  }

  async ensureSchema() {
    if (this.mode !== 'feishu' || !this.table) return [];
    const missing = await this.inspectSchema();
    for (const col of REQUIRED_COLUMNS) {
      if (missing.includes(col.name)) {
        await this.table.addField({ type: col.type, name: col.name });
      }
    }
    return await this.inspectSchema();
  }

  async listTasks() {
    if (this.mode === 'local') {
      try {
        const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
        return raw ? JSON.parse(raw) : [];
      } catch {
        return [];
      }
    }

    const missing = await this.inspectSchema();
    if (missing.length > 0) return [];

    const tasks = [];
    let pageToken = undefined;
    let hasMore = true;

    while (hasMore) {
      const res = await this.table.getRecords({ pageSize: 500, pageToken });
      const records = res?.records || [];
      for (const rec of records) {
        const fields = rec.fields || {};
        const product = extractText(fields[this.fieldMap.product.id]);
        const site = extractText(fields[this.fieldMap.site.id]);
        const ad_group = extractText(fields[this.fieldMap.ad_group.id]);
        const item = extractText(fields[this.fieldMap.item.id]);
        const slotsRaw = extractText(fields[this.fieldMap.slots_json.id]);
        const summary = extractText(fields[this.fieldMap.summary.id]);
        const updated_at = extractText(fields[this.fieldMap.updated_at.id]);
        const enabledVal = fields[this.fieldMap.enabled.id];

        // 跳过完全空白的默认占位行
        if (!product && !site && !ad_group && !item && !slotsRaw) {
          continue;
        }

        const time_slots = safeParseSlotsJson(slotsRaw);
        tasks.push({
          id: rec.recordId,
          product,
          site,
          ad_group,
          item,
          enabled: Boolean(enabledVal),
          time_slots,
          summary: summary || formatTimeSlotsSummary(time_slots),
          updated_at,
        });
      }
      hasMore = Boolean(res?.hasMore && res?.pageToken);
      pageToken = res?.pageToken;
    }

    return tasks;
  }

  _buildFeishuFieldsPayload(task) {
    const cleanSlots = (task.time_slots || []).map((s) => ({
      start_time: s.start_time,
      end_time: s.end_time,
      interval_minutes: Number(s.interval_minutes),
    }));
    const summary = formatTimeSlotsSummary(cleanSlots);
    const nowStr = formatBeijingNow();

    const makeTextValue = (fieldMeta, str) => {
      if (fieldMeta.type === FieldType.Text) {
        return [{ type: 'text', text: String(str ?? '') }];
      }
      return String(str ?? '');
    };

    return {
      [this.fieldMap.product.id]: makeTextValue(this.fieldMap.product, task.product),
      [this.fieldMap.site.id]: makeTextValue(this.fieldMap.site, task.site),
      [this.fieldMap.ad_group.id]: makeTextValue(this.fieldMap.ad_group, task.ad_group),
      [this.fieldMap.item.id]: makeTextValue(this.fieldMap.item, task.item),
      [this.fieldMap.enabled.id]: Boolean(task.enabled),
      [this.fieldMap.summary.id]: makeTextValue(this.fieldMap.summary, summary),
      [this.fieldMap.slots_json.id]: makeTextValue(
        this.fieldMap.slots_json,
        JSON.stringify(cleanSlots)
      ),
      [this.fieldMap.updated_at.id]: makeTextValue(this.fieldMap.updated_at, nowStr),
    };
  }

  async saveTask(task) {
    const cleanSlots = (task.time_slots || []).map((s, idx) => ({
      id: s.id || `slot_${Date.now()}_${idx}`,
      start_time: s.start_time,
      end_time: s.end_time,
      interval_minutes: Number(s.interval_minutes),
    }));
    const summary = formatTimeSlotsSummary(cleanSlots);
    const nowStr = formatBeijingNow();

    if (this.mode === 'local') {
      const list = await this.listTasks();
      if (task.id) {
        const updated = list.map((t) =>
          t.id === task.id
            ? { ...task, time_slots: cleanSlots, summary, updated_at: nowStr }
            : t
        );
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(updated));
        return task.id;
      } else {
        const newId = `local_${Date.now()}`;
        const next = [
          { ...task, id: newId, time_slots: cleanSlots, summary, updated_at: nowStr },
          ...list,
        ];
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(next));
        return newId;
      }
    }

    const fields = this._buildFeishuFieldsPayload({ ...task, time_slots: cleanSlots });
    if (task.id) {
      await this.table.setRecord(task.id, { fields });
      return task.id;
    } else {
      const recordId = await this.table.addRecord({ fields });
      return recordId;
    }
  }

  async toggleEnabled(recordId, enabled) {
    if (this.mode === 'local') {
      const list = await this.listTasks();
      const nowStr = formatBeijingNow();
      const updated = list.map((t) =>
        t.id === recordId ? { ...t, enabled: Boolean(enabled), updated_at: nowStr } : t
      );
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(updated));
      return;
    }

    const nowStr = formatBeijingNow();
    await this.table.setRecord(recordId, {
      fields: {
        [this.fieldMap.enabled.id]: Boolean(enabled),
        [this.fieldMap.updated_at.id]: [{ type: 'text', text: nowStr }],
      },
    });
  }

  async deleteTask(recordId) {
    if (this.mode === 'local') {
      const list = await this.listTasks();
      const filtered = list.filter((t) => t.id !== recordId);
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(filtered));
      return;
    }
    await this.table.deleteRecord(recordId);
  }
}

export const bitableService = new BitableService();

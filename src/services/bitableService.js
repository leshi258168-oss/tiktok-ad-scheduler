import { bitable, FieldType } from '@lark-base-open/js-sdk';
import {
  formatBeijingNow,
  formatScheduleSummary,
  safeParseScheduleJson,
  uid,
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

const LOCAL_STORAGE_KEY = 'feishu_ad_scheduler_preview_tasks_v3';

const DEMO_SEED_TASKS = [
  {
    id: 'demo_rec_01',
    product: '吸尘器',
    site: '美国',
    ad_group: '链接1-26.8.31',
    item: 'SKU-10086',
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
    this.fieldMap = {};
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
      // 降级本地预览模式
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

        if (!product && !site && !ad_group && !item && !slotsRaw) continue;

        const schedule = safeParseScheduleJson(slotsRaw);
        tasks.push({
          id: rec.recordId,
          product,
          site,
          ad_group,
          item,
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
        JSON.stringify(cleanSchedule)
      ),
      [this.fieldMap.updated_at.id]: makeTextValue(this.fieldMap.updated_at, nowStr),
    };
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
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(updated));
        return task.id;
      } else {
        const newId = uid('local');
        const next = [
          { ...task, id: newId, schedule: hydrated, summary, updated_at: nowStr },
          ...list,
        ];
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(next));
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
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(updated));
      return;
    }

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
      localStorage.setItem(
        LOCAL_STORAGE_KEY,
        JSON.stringify(list.filter((t) => t.id !== recordId))
      );
      return;
    }
    await this.table.deleteRecord(recordId);
  }
}

export const bitableService = new BitableService();

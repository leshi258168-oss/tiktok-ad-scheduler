import * as larkBaseSdk from '@lark-base-open/js-sdk';
const { bitable, FieldType, PermissionEntity, OperationType } = larkBaseSdk;
import {
  formatBeijingNow,
  formatScheduleSummary,
  safeParseScheduleJson,
  uid,
} from '../utils/scheduleValidator.js';
import {
  formatRuleSetSummary,
  makeGmvMaxTemplate,
  resolveModuleSwitches,
  safeParseRuleConfigJson,
  validateRuleSet,
} from '../utils/ruleValidator.js';

export const SYSTEM_COLUMNS = [
  { key: 'enabled', name: '启用状态', aliases: ['启用状态'], type: FieldType.Checkbox },
  { key: 'summary', name: '时段可读摘要', aliases: ['时段可读摘要'], type: FieldType.Text },
  { key: 'slots_json', name: '时段配置JSON', aliases: ['时段配置JSON'], type: FieldType.Text },
  { key: 'updated_at', name: '更新时间', aliases: ['更新时间'], type: FieldType.Text },
  { key: 'rule_set_id', name: '关联策略ID', aliases: ['关联策略ID', '关联规则ID'], type: FieldType.Text, optionalInit: true },
  { key: 'rule_set_name', name: '关联策略名称', aliases: ['关联策略名称', '关联规则名称'], type: FieldType.Text, optionalInit: true },
  { key: 'asset_id', name: '关联资产ID', aliases: ['关联资产ID'], type: FieldType.Text, optionalInit: true },
];

export const ASSET_TABLE_COLUMNS = [
  { key: 'asset_id', name: '资产ID', aliases: ['资产ID'], type: FieldType.Text },
  { key: 'advertiser_name', name: '广告户', aliases: ['广告户'], type: FieldType.Text },
  { key: 'region', name: '站点', aliases: ['站点'], type: FieldType.Text },
  { key: 'campaign_name', name: '广告组', aliases: ['广告组'], type: FieldType.Text },
  { key: 'product_name', name: '商品', aliases: ['商品'], type: FieldType.Text },
  { key: 'advertiser_id', name: 'advertiser_id', aliases: ['advertiser_id'], type: FieldType.Text },
  { key: 'store_id', name: 'store_id', aliases: ['store_id'], type: FieldType.Text },
  { key: 'campaign_id', name: 'campaign_id', aliases: ['campaign_id'], type: FieldType.Text },
  { key: 'spu_id', name: 'spu_id', aliases: ['spu_id'], type: FieldType.Text },
  { key: 'feishu_chat_id', name: 'feishu_chat_id', aliases: ['feishu_chat_id', '通知群ID'], type: FieldType.Text },
  { key: 'enabled', name: '启用状态', aliases: ['启用状态'], type: FieldType.Checkbox },
  { key: 'remark', name: '备注', aliases: ['备注'], type: FieldType.Text },
  { key: 'updated_at', name: '更新时间', aliases: ['更新时间'], type: FieldType.Text },
];

export const RULE_TABLE_COLUMNS = [
  { key: 'rule_set_id', name: '策略ID', aliases: ['策略ID', '规则ID'], type: FieldType.Text },
  { key: 'name', name: '策略名称', aliases: ['策略名称', '规则名称'], type: FieldType.Text },
  { key: 'category', name: '策略类型', aliases: ['策略类型', '规则类型'], type: FieldType.Text },
  { key: 'enabled', name: '启用状态', aliases: ['启用状态'], type: FieldType.Checkbox },
  { key: 'summary', name: '策略可读摘要', aliases: ['策略可读摘要', '规则可读摘要'], type: FieldType.Text },
  { key: 'config_json', name: '策略配置JSON', aliases: ['策略配置JSON', '规则配置JSON'], type: FieldType.Text },
  { key: 'updated_at', name: '更新时间', aliases: ['更新时间'], type: FieldType.Text },
];

export const DEFAULT_HIERARCHY_NAMES = ['广告户', '站点', '广告组', '商品'];
const TASK_TABLE_PREFERRED_NAME = '定时编排';
const RULE_TABLE_NAMES = ['策略引擎', '规则引擎'];
const RULE_TABLE_PRIMARY_NAME = '策略引擎';
const ASSET_TABLE_NAME = '资产映射';
const CONFIG_TABLE_NAME = '_编排配置';
const CONFIG_KEY_PREFIX = 'schema_v1_';

const LOCAL_TASKS_KEY = 'feishu_ad_scheduler_tasks_v8';
const LOCAL_CONFIG_KEY = 'feishu_ad_scheduler_config_v8';
const LOCAL_RULES_KEY = 'feishu_ad_scheduler_rules_v8';
const LOCAL_ASSETS_KEY = 'feishu_ad_scheduler_assets_v8';

function findColMeta(byName, col) {
  const candidates = col.aliases || [col.name];
  for (const n of candidates) {
    if (byName.has(n)) return byName.get(n);
  }
  return null;
}

const DEMO_CONFIG = {
  owner_user_id: 'local_owner',
  hierarchy_fields: [
    { field_id: 'fld_demo_1', name: '广告户' },
    { field_id: 'fld_demo_2', name: '站点' },
    { field_id: 'fld_demo_3', name: '广告组' },
    { field_id: 'fld_demo_4', name: '商品' },
  ],
};

function makeDemoRuleRecord() {
  const tpl = makeGmvMaxTemplate();
  const v = validateRuleSet({ ...tpl, rule_set_id: 'stg_gmv_v32' });
  return {
    id: 'demo_rule_01',
    rule_set_id: 'stg_gmv_v32',
    name: tpl.name,
    category: tpl.category,
    enabled: true,
    config: safeParseRuleConfigJson(JSON.stringify(v.normalized), tpl.name, tpl.category, 'stg_gmv_v32'),
    summary: formatRuleSetSummary(v.normalized),
    updated_at: '2026-12-15 10:00:00',
  };
}

const DEMO_SEED_ASSETS = [
  {
    id: 'demo_ast_01',
    asset_id: 'ast_demo01',
    advertiser_name: '示例广告户A',
    region: 'US',
    campaign_name: '示例广告组-01',
    product_name: 'SKU-001',
    advertiser_id: '7100000000000000001',
    store_id: '7200000000000000001',
    campaign_id: '1800000000000000001',
    spu_id: '1700000000000000001',
    feishu_chat_id: 'oc_demo_chat_001',
    enabled: true,
    remark: '本地预览示例资产',
    updated_at: '2026-12-17 10:00:00',
  },
];

const DEMO_SEED_TASKS = [
  {
    id: 'demo_rec_01',
    hierarchy_values: {
      fld_demo_1: '示例广告户A',
      fld_demo_2: 'US',
      fld_demo_3: '示例广告组-01',
      fld_demo_4: 'SKU-001',
    },
    asset_id: 'ast_demo01',
    rule_set_id: 'stg_gmv_v32',
    rule_set_name: 'GMV Max 策略模板',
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
    updated_at: '2026-12-17 10:05:00',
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
    this.taskTable = null;
    this.taskTableId = '';
    this.ruleTable = null;
    this.assetTable = null;
    this.currentUserId = '';
    this.ownerUserId = '';
    this.hasBaseManagePerm = null; // true=多维表格管理员/所有者, false=非管理员, null=降级按 owner 判定
    this.systemFieldMap = {};
    this.ruleFieldMap = {};
    this.assetFieldMap = {};
    this.hierarchyFields = [];
    this.allTextFields = [];
  }

  isOwner() {
    if (this.mode === 'local') return true;
    if (!this.ownerUserId) return true;
    return Boolean(this.currentUserId && this.currentUserId === this.ownerUserId);
  }

  isAdmin() {
    if (this.mode === 'local') return true;
    if (this.hasBaseManagePerm === true) return true;
    if (this.hasBaseManagePerm === false) {
      return Boolean(this.ownerUserId && this.currentUserId && this.currentUserId === this.ownerUserId);
    }
    return this.isOwner();
  }

  async _detectBaseManagePerm() {
    try {
      if (
        PermissionEntity &&
        OperationType &&
        typeof bitable?.base?.getPermission === 'function'
      ) {
        const canManage = await withTimeout(
          bitable.base.getPermission({
            entity: PermissionEntity.Base,
            type: OperationType.Manageable,
          }),
          2000
        );
        this.hasBaseManagePerm = Boolean(canManage);
        return;
      }
    } catch {
      // 忽略 SDK 不支持或超时，降级走 owner 判定
    }
    this.hasBaseManagePerm = null;
  }

  async _findTableByName(targetName) {
    const tables = await bitable.base.getTableList();
    for (const t of tables) {
      const name = (await t.getName())?.trim();
      if (name === targetName) return t;
    }
    return null;
  }

  async _findStrategyTable() {
    const tables = await bitable.base.getTableList();
    const named = [];
    for (const t of tables) {
      const name = (await t.getName())?.trim();
      named.push({ t, name });
    }
    for (const target of RULE_TABLE_NAMES) {
      const hit = named.find((x) => x.name === target);
      if (hit) return hit.t;
    }
    return null;
  }

  async _resolveTables() {
    const tables = await bitable.base.getTableList();
    let taskTbl = null;
    let ruleTbl = null;
    let assetTbl = null;
    let firstOther = null;

    const named = [];
    for (const t of tables) {
      const name = (await t.getName())?.trim();
      named.push({ t, name });
    }

    for (const { t, name } of named) {
      if (name === TASK_TABLE_PREFERRED_NAME) {
        taskTbl = t;
      } else if (name === RULE_TABLE_NAMES[0]) {
        ruleTbl = t;
      } else if (name === RULE_TABLE_NAMES[1] && !ruleTbl) {
        ruleTbl = t;
      } else if (name === ASSET_TABLE_NAME) {
        assetTbl = t;
      } else if (
        name !== CONFIG_TABLE_NAME &&
        !RULE_TABLE_NAMES.includes(name) &&
        name !== ASSET_TABLE_NAME &&
        !firstOther
      ) {
        firstOther = t;
      }
    }

    this.taskTable = taskTbl || firstOther || (await bitable.base.getActiveTable());
    this.taskTableId = this.taskTable?.id || 'default';
    this.ruleTable = ruleTbl;
    this.assetTable = assetTbl;
  }

  async init() {
    try {
      const active = await withTimeout(bitable.base.getActiveTable(), 2500);
      if (active) {
        this.mode = 'feishu';
        try {
          this.currentUserId = (await bitable.bridge.getUserId()) || '';
        } catch {
          this.currentUserId = '';
        }
        await this._detectBaseManagePerm();
        await this._resolveTables();
        const taskSchema = await this.reloadTaskSchema();
        const ruleSchema = await this.reloadRuleSchema();
        const assetSchema = await this.reloadAssetSchema();
        return {
          mode: 'feishu',
          ...taskSchema,
          ...ruleSchema,
          ...assetSchema,
          isAdmin: this.isAdmin(),
        };
      }
    } catch {
      // 降级本地预览模式
    }

    this.mode = 'local';
    this.currentUserId = 'local_owner';
    if (!localStorage.getItem(LOCAL_CONFIG_KEY)) {
      localStorage.setItem(LOCAL_CONFIG_KEY, JSON.stringify(DEMO_CONFIG));
    }
    if (!localStorage.getItem(LOCAL_RULES_KEY)) {
      localStorage.setItem(LOCAL_RULES_KEY, JSON.stringify([makeDemoRuleRecord()]));
    }
    if (!localStorage.getItem(LOCAL_ASSETS_KEY)) {
      localStorage.setItem(LOCAL_ASSETS_KEY, JSON.stringify(DEMO_SEED_ASSETS));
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
      missingRuleColumns: [],
      hasRuleTable: true,
      missingAssetColumns: [],
      hasAssetTable: true,
      hierarchyFields: this.hierarchyFields,
      allTextFields: this.allTextFields,
      isOwner: true,
      isAdmin: true,
    };
  }

  async _getOrCreateConfigTable(createIfMissing = false) {
    const existing = await this._findTableByName(CONFIG_TABLE_NAME);
    if (existing) return existing;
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

      const configKey = `${CONFIG_KEY_PREFIX}${this.taskTableId}`;
      const res = await cfgTable.getRecords({ pageSize: 200 });
      for (const rec of res?.records || []) {
        if (extractText(rec.fields?.[keyField.id]) === configKey) {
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

    const configKey = `${CONFIG_KEY_PREFIX}${this.taskTableId}`;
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

  async reloadTaskSchema() {
    if (this.mode === 'local') {
      const cfg = JSON.parse(localStorage.getItem(LOCAL_CONFIG_KEY) || '{}');
      this.hierarchyFields = cfg.hierarchy_fields || DEMO_CONFIG.hierarchy_fields;
      this.allTextFields = this.hierarchyFields;
      return {
        missingSystemColumns: [],
        hierarchyFields: this.hierarchyFields,
        allTextFields: this.allTextFields,
        isOwner: true,
      };
    }

    await this._resolveTables();
    const fieldMetaList = await this.taskTable.getFieldMetaList();
    const byName = new Map(fieldMetaList.map((f) => [f.name.trim(), f]));
    const byId = new Map(fieldMetaList.map((f) => [f.id, f]));

    this.systemFieldMap = {};
    const missingSystemColumns = [];
    const systemFieldIds = new Set();

    for (const col of SYSTEM_COLUMNS) {
      const found = findColMeta(byName, col);
      if (found) {
        this.systemFieldMap[col.key] = found;
        systemFieldIds.add(found.id);
      } else if (!col.optionalInit) {
        missingSystemColumns.push(col.name);
      }
    }

    // 若已存在核心系统列但缺少新增的「关联规则ID / 关联规则名称」，静默自动补齐
    if (missingSystemColumns.length === 0) {
      for (const col of SYSTEM_COLUMNS.filter((c) => c.optionalInit)) {
        if (!this.systemFieldMap[col.key]) {
          try {
            const newId = await this.taskTable.addField({ type: col.type, name: col.name });
            this.systemFieldMap[col.key] = { id: newId, name: col.name, type: col.type };
            systemFieldIds.add(newId);
          } catch {
            // 仅只读权限时忽略
          }
        }
      }
    }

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

    const saved = await this._readSavedConfig();
    if (saved) {
      this.ownerUserId = saved.owner_user_id || this.currentUserId;
      const resolved = [];
      for (const item of saved.hierarchy_fields || []) {
        const liveMeta = byId.get(item.field_id);
        if (liveMeta && !systemFieldIds.has(liveMeta.id)) {
          resolved.push({ field_id: liveMeta.id, name: liveMeta.name, type: liveMeta.type });
        }
      }
      this.hierarchyFields = resolved;
    } else {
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
          // ignore
        }
      }
    }

    return {
      missingSystemColumns,
      hierarchyFields: this.hierarchyFields,
      allTextFields: this.allTextFields,
      isOwner: this.isOwner(),
      isAdmin: this.isAdmin(),
    };
  }

  async reloadRuleSchema() {
    if (this.mode === 'local') {
      return { hasRuleTable: true, missingRuleColumns: [] };
    }
    this.ruleTable = await this._findStrategyTable();
    if (!this.ruleTable) {
      this.ruleFieldMap = {};
      return {
        hasRuleTable: false,
        missingRuleColumns: RULE_TABLE_COLUMNS.map((c) => c.name),
      };
    }

    const metas = await this.ruleTable.getFieldMetaList();
    const byName = new Map(metas.map((f) => [f.name.trim(), f]));
    this.ruleFieldMap = {};
    const missingRuleColumns = [];
    for (const col of RULE_TABLE_COLUMNS) {
      const found = findColMeta(byName, col);
      if (found) {
        this.ruleFieldMap[col.key] = found;
      } else {
        missingRuleColumns.push(col.name);
      }
    }
    return { hasRuleTable: true, missingRuleColumns };
  }

  async ensureTaskSchema() {
    if (this.mode !== 'feishu' || !this.taskTable) return await this.reloadTaskSchema();
    const fieldMetaList = await this.taskTable.getFieldMetaList();
    const byName = new Map(fieldMetaList.map((f) => [f.name.trim(), f]));
    const systemNames = new Set(SYSTEM_COLUMNS.flatMap((c) => c.aliases || [c.name]));
    const existingBiz = fieldMetaList.filter(
      (f) => !systemNames.has(f.name.trim()) && !(f.isPrimary && f.name === '文本')
    );

    const createdBizIds = [];
    if (existingBiz.length === 0) {
      for (const name of DEFAULT_HIERARCHY_NAMES) {
        const fid = await this.taskTable.addField({ type: FieldType.Text, name });
        createdBizIds.push({ field_id: fid });
      }
    } else {
      existingBiz.forEach((f) => createdBizIds.push({ field_id: f.id }));
    }

    for (const col of SYSTEM_COLUMNS) {
      if (!findColMeta(byName, col)) {
        await this.taskTable.addField({ type: col.type, name: col.name });
      }
    }

    this.ownerUserId = this.ownerUserId || this.currentUserId;
    await this._writeSavedConfig({
      owner_user_id: this.ownerUserId,
      hierarchy_fields: createdBizIds,
    });
    return await this.reloadTaskSchema();
  }

  async ensureRuleSchema() {
    if (this.mode !== 'feishu') return { hasRuleTable: true, missingRuleColumns: [] };
    this.ruleTable = await this._findStrategyTable();
    if (!this.ruleTable) {
      const { tableId } = await bitable.base.addTable({
        name: RULE_TABLE_PRIMARY_NAME,
        fields: RULE_TABLE_COLUMNS.map((c) => ({ type: c.type, name: c.name })),
      });
      this.ruleTable = await bitable.base.getTableById(tableId);
    } else {
      const metas = await this.ruleTable.getFieldMetaList();
      const byName = new Map(metas.map((f) => [f.name.trim(), f]));
      for (const col of RULE_TABLE_COLUMNS) {
        if (!findColMeta(byName, col)) {
          await this.ruleTable.addField({ type: col.type, name: col.name });
        }
      }
    }
    return await this.reloadRuleSchema();
  }

  async reloadAssetSchema() {
    if (this.mode === 'local') {
      return { hasAssetTable: true, missingAssetColumns: [] };
    }
    this.assetTable = await this._findTableByName(ASSET_TABLE_NAME);
    if (!this.assetTable) {
      this.assetFieldMap = {};
      return {
        hasAssetTable: false,
        missingAssetColumns: ASSET_TABLE_COLUMNS.map((c) => c.name),
      };
    }
    const metas = await this.assetTable.getFieldMetaList();
    const byName = new Map(metas.map((f) => [f.name.trim(), f]));
    this.assetFieldMap = {};
    const missingAssetColumns = [];
    for (const col of ASSET_TABLE_COLUMNS) {
      const found = findColMeta(byName, col);
      if (found) {
        this.assetFieldMap[col.key] = found;
      } else {
        missingAssetColumns.push(col.name);
      }
    }
    return { hasAssetTable: true, missingAssetColumns };
  }

  async ensureAssetSchema() {
    if (this.mode !== 'feishu') return { hasAssetTable: true, missingAssetColumns: [] };
    this.assetTable = await this._findTableByName(ASSET_TABLE_NAME);
    if (!this.assetTable) {
      const { tableId } = await bitable.base.addTable({
        name: ASSET_TABLE_NAME,
        fields: [{ type: FieldType.Text, name: ASSET_TABLE_COLUMNS[0].name }],
      });
      this.assetTable = await bitable.base.getTableById(tableId);
    }
    const metas = await this.assetTable.getFieldMetaList();
    const byName = new Map(metas.map((f) => [f.name.trim(), f]));
    for (const col of ASSET_TABLE_COLUMNS) {
      if (!findColMeta(byName, col)) {
        await this.assetTable.addField({ type: col.type, name: col.name });
      }
    }
    return await this.reloadAssetSchema();
  }

  async saveHierarchyConfig(items) {
    if (!this.isOwner()) {
      throw new Error('仅表格创建者可修改编排字段配置');
    }
    const cleanItems = items
      .map((it) => ({ ...it, name: (it.name || '').trim() }))
      .filter((it) => it.name);
    if (cleanItems.length === 0) throw new Error('至少需要保留 1 个层级字段');

    if (this.mode === 'local') {
      const nextFields = cleanItems.map((it) => ({
        field_id: it.field_id || uid('fld'),
        name: it.name,
      }));
      await this._writeSavedConfig({
        owner_user_id: this.ownerUserId || 'local_owner',
        hierarchy_fields: nextFields,
      });
      return await this.reloadTaskSchema();
    }

    const fieldMetaList = await this.taskTable.getFieldMetaList();
    const byId = new Map(fieldMetaList.map((f) => [f.id, f]));
    const finalRefs = [];

    for (const it of cleanItems) {
      if (it.field_id && byId.has(it.field_id)) {
        const existing = byId.get(it.field_id);
        if (existing.name !== it.name) {
          await this.taskTable.setField(it.field_id, { name: it.name });
        }
        finalRefs.push({ field_id: it.field_id });
      } else {
        const sameName = fieldMetaList.find((f) => f.name.trim() === it.name);
        if (sameName) {
          finalRefs.push({ field_id: sameName.id });
        } else {
          const newFieldId = await this.taskTable.addField({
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
    return await this.reloadTaskSchema();
  }

  // ==================== 定时编排 CRUD ====================

  async listTasks() {
    if (this.mode === 'local') {
      try {
        return JSON.parse(localStorage.getItem(LOCAL_TASKS_KEY) || '[]');
      } catch {
        return [];
      }
    }
    if (!this.systemFieldMap.slots_json) return [];

    const tasks = [];
    let pageToken = undefined;
    let hasMore = true;

    while (hasMore) {
      const res = await this.taskTable.getRecords({ pageSize: 500, pageToken });
      for (const rec of res?.records || []) {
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
        const rule_set_id = this.systemFieldMap.rule_set_id
          ? extractText(fields[this.systemFieldMap.rule_set_id.id])
          : '';
        const rule_set_name = this.systemFieldMap.rule_set_name
          ? extractText(fields[this.systemFieldMap.rule_set_name.id])
          : '';
        const asset_id = this.systemFieldMap.asset_id
          ? extractText(fields[this.systemFieldMap.asset_id.id])
          : '';

        if (!hasAnyBiz && !slotsRaw) continue;

        const schedule = safeParseScheduleJson(slotsRaw);
        tasks.push({
          id: rec.recordId,
          hierarchy_values,
          asset_id,
          rule_set_id,
          rule_set_name,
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
        localStorage.setItem(
          LOCAL_TASKS_KEY,
          JSON.stringify([{ ...task, id: newId, schedule: hydrated, summary, updated_at: nowStr }, ...list])
        );
        return newId;
      }
    }

    const makeVal = (fieldType, str) =>
      fieldType === FieldType.Text ? [{ type: 'text', text: String(str ?? '') }] : String(str ?? '');

    const fields = {
      [this.systemFieldMap.enabled.id]: Boolean(task.enabled),
      [this.systemFieldMap.summary.id]: makeVal(this.systemFieldMap.summary.type, summary),
      [this.systemFieldMap.slots_json.id]: makeVal(
        this.systemFieldMap.slots_json.type,
        JSON.stringify(cleanSchedule)
      ),
      [this.systemFieldMap.updated_at.id]: makeVal(this.systemFieldMap.updated_at.type, nowStr),
    };

    if (this.systemFieldMap.rule_set_id) {
      fields[this.systemFieldMap.rule_set_id.id] = makeVal(
        this.systemFieldMap.rule_set_id.type,
        task.rule_set_id || ''
      );
    }
    if (this.systemFieldMap.rule_set_name) {
      fields[this.systemFieldMap.rule_set_name.id] = makeVal(
        this.systemFieldMap.rule_set_name.type,
        task.rule_set_name || ''
      );
    }
    if (this.systemFieldMap.asset_id) {
      fields[this.systemFieldMap.asset_id.id] = makeVal(
        this.systemFieldMap.asset_id.type,
        task.asset_id || ''
      );
    }

    for (const hf of this.hierarchyFields) {
      fields[hf.field_id] = makeVal(hf.type, task.hierarchy_values?.[hf.field_id] || '');
    }

    if (task.id) {
      await this.taskTable.setRecord(task.id, { fields });
      return task.id;
    }
    return await this.taskTable.addRecord({ fields });
  }

  async toggleTaskEnabled(recordId, enabled) {
    const nowStr = formatBeijingNow();
    if (this.mode === 'local') {
      const list = await this.listTasks();
      localStorage.setItem(
        LOCAL_TASKS_KEY,
        JSON.stringify(list.map((t) => (t.id === recordId ? { ...t, enabled: Boolean(enabled), updated_at: nowStr } : t)))
      );
      return;
    }
    await this.taskTable.setRecord(recordId, {
      fields: {
        [this.systemFieldMap.enabled.id]: Boolean(enabled),
        [this.systemFieldMap.updated_at.id]: [{ type: 'text', text: nowStr }],
      },
    });
  }

  async deleteTask(recordId) {
    if (!this.isAdmin()) {
      throw new Error('仅管理员以上权限可删除定时编排');
    }
    if (this.mode === 'local') {
      const list = await this.listTasks();
      localStorage.setItem(LOCAL_TASKS_KEY, JSON.stringify(list.filter((t) => t.id !== recordId)));
      return;
    }
    await this.taskTable.deleteRecord(recordId);
  }

  // ==================== 规则引擎 CRUD ====================

  async listRules() {
    if (this.mode === 'local') {
      try {
        return JSON.parse(localStorage.getItem(LOCAL_RULES_KEY) || '[]');
      } catch {
        return [];
      }
    }
    if (!this.ruleTable || Object.keys(this.ruleFieldMap).length < RULE_TABLE_COLUMNS.length) {
      return [];
    }

    const rules = [];
    let pageToken = undefined;
    let hasMore = true;

    while (hasMore) {
      const res = await this.ruleTable.getRecords({ pageSize: 500, pageToken });
      for (const rec of res?.records || []) {
        const fields = rec.fields || {};
        const rule_set_id = extractText(fields[this.ruleFieldMap.rule_set_id.id]);
        const name = extractText(fields[this.ruleFieldMap.name.id]);
        const category = extractText(fields[this.ruleFieldMap.category.id]) || 'exclude';
        const enabledVal = fields[this.ruleFieldMap.enabled.id];
        const summary = extractText(fields[this.ruleFieldMap.summary.id]);
        const configRaw = extractText(fields[this.ruleFieldMap.config_json.id]);
        const updated_at = extractText(fields[this.ruleFieldMap.updated_at.id]);

        if (!rule_set_id && !name && !configRaw) continue;

        const config = safeParseRuleConfigJson(configRaw, name, category, rule_set_id);
        rules.push({
          id: rec.recordId,
          rule_set_id: rule_set_id || rec.recordId,
          name: name || config.rule_set_name || '未命名策略',
          category,
          enabled: Boolean(enabledVal),
          config,
          summary: summary || formatRuleSetSummary(config),
          updated_at,
        });
      }
      hasMore = Boolean(res?.hasMore && res?.pageToken);
      pageToken = res?.pageToken;
    }
    return rules;
  }

  async saveRule(ruleObj) {
    const ruleSetId =
      ruleObj.rule_set_id || `stg_${Date.now().toString(36).slice(-5)}${Math.random().toString(36).slice(2, 4)}`;
    const normalized = {
      ...ruleObj.normalized,
      rule_set_id: ruleSetId,
    };
    const summary = formatRuleSetSummary(normalized);
    const nowStr = formatBeijingNow();

    if (this.mode === 'local') {
      const list = await this.listRules();
      const hydrated = safeParseRuleConfigJson(
        JSON.stringify(normalized),
        normalized.rule_set_name,
        normalized.category,
        ruleSetId
      );
      if (ruleObj.id) {
        const updated = list.map((r) =>
          r.id === ruleObj.id
            ? {
                ...r,
                rule_set_id: ruleSetId,
                name: normalized.rule_set_name,
                category: normalized.category,
                enabled: Boolean(ruleObj.enabled),
                config: hydrated,
                summary,
                updated_at: nowStr,
              }
            : r
        );
        localStorage.setItem(LOCAL_RULES_KEY, JSON.stringify(updated));
        return ruleObj.id;
      } else {
        const newRecId = uid('local_rule');
        const next = [
          {
            id: newRecId,
            rule_set_id: ruleSetId,
            name: normalized.rule_set_name,
            category: normalized.category,
            enabled: Boolean(ruleObj.enabled),
            config: hydrated,
            summary,
            updated_at: nowStr,
          },
          ...list,
        ];
        localStorage.setItem(LOCAL_RULES_KEY, JSON.stringify(next));
        return newRecId;
      }
    }

    const makeVal = (fieldType, str) =>
      fieldType === FieldType.Text ? [{ type: 'text', text: String(str ?? '') }] : String(str ?? '');

    const fields = {
      [this.ruleFieldMap.rule_set_id.id]: makeVal(this.ruleFieldMap.rule_set_id.type, ruleSetId),
      [this.ruleFieldMap.name.id]: makeVal(this.ruleFieldMap.name.type, normalized.rule_set_name),
      [this.ruleFieldMap.category.id]: makeVal(this.ruleFieldMap.category.type, normalized.category),
      [this.ruleFieldMap.enabled.id]: Boolean(ruleObj.enabled),
      [this.ruleFieldMap.summary.id]: makeVal(this.ruleFieldMap.summary.type, summary),
      [this.ruleFieldMap.config_json.id]: makeVal(
        this.ruleFieldMap.config_json.type,
        JSON.stringify(normalized)
      ),
      [this.ruleFieldMap.updated_at.id]: makeVal(this.ruleFieldMap.updated_at.type, nowStr),
    };

    if (ruleObj.id) {
      await this.ruleTable.setRecord(ruleObj.id, { fields });
      return ruleObj.id;
    }
    return await this.ruleTable.addRecord({ fields });
  }

  async toggleRuleEnabled(recordId, enabled) {
    const nowStr = formatBeijingNow();
    if (this.mode === 'local') {
      const list = await this.listRules();
      localStorage.setItem(
        LOCAL_RULES_KEY,
        JSON.stringify(list.map((r) => (r.id === recordId ? { ...r, enabled: Boolean(enabled), updated_at: nowStr } : r)))
      );
      return;
    }
    await this.ruleTable.setRecord(recordId, {
      fields: {
        [this.ruleFieldMap.enabled.id]: Boolean(enabled),
        [this.ruleFieldMap.updated_at.id]: [{ type: 'text', text: nowStr }],
      },
    });
  }

  async deleteRule(recordId) {
    if (!this.isAdmin()) {
      throw new Error('仅管理员以上权限可删除策略');
    }
    if (this.mode === 'local') {
      const list = await this.listRules();
      localStorage.setItem(LOCAL_RULES_KEY, JSON.stringify(list.filter((r) => r.id !== recordId)));
      return;
    }
    await this.ruleTable.deleteRecord(recordId);
  }

  async quickRenameRule(rec, newName) {
    if (!this.isAdmin()) {
      throw new Error('仅管理员以上权限可快捷修改策略名称');
    }
    const cleanName = String(newName || '').trim();
    if (!cleanName) {
      throw new Error('策略名称不能为空');
    }
    const cfg = rec.config || {};
    const sw = resolveModuleSwitches(cfg);
    const check = validateRuleSet({
      rule_set_id: rec.rule_set_id,
      name: cleanName,
      module_switches: sw,
      global_params: cfg.global_params || {},
      pullback_blacklist_vids: cfg.pullback_blacklist_vids || [],
      next_day_restore: { ...(cfg.next_day_restore || {}), enabled: sw.next_day_restore_enabled },
      boost_config: {
        ...(cfg.boost_config || {}),
        enabled: sw.boost_start_enabled || sw.boost_stop_enabled,
        start_enabled: sw.boost_start_enabled,
        stop_enabled: sw.boost_stop_enabled,
      },
      rules: cfg.rules || [],
    });
    const normalized = check.valid
      ? check.normalized
      : { ...cfg, rule_set_id: rec.rule_set_id, rule_set_name: cleanName };
    return await this.saveRule({
      id: rec.id,
      rule_set_id: rec.rule_set_id,
      enabled: rec.enabled,
      normalized,
    });
  }

  async quickToggleRuleSwitch(rec, switchKey) {
    const cfg = rec.config || {};
    const curSw = resolveModuleSwitches(cfg);
    const nextVal = !curSw[switchKey];
    const nextSw = { ...curSw, [switchKey]: nextVal };
    const check = validateRuleSet({
      rule_set_id: rec.rule_set_id,
      name: rec.name,
      module_switches: nextSw,
      global_params: cfg.global_params || {},
      pullback_blacklist_vids: cfg.pullback_blacklist_vids || [],
      next_day_restore: { ...(cfg.next_day_restore || {}), enabled: nextSw.next_day_restore_enabled },
      boost_config: {
        ...(cfg.boost_config || {}),
        enabled: nextSw.boost_start_enabled || nextSw.boost_stop_enabled,
        start_enabled: nextSw.boost_start_enabled,
        stop_enabled: nextSw.boost_stop_enabled,
      },
      rules: cfg.rules || [],
    });
    if (!check.valid) {
      throw new Error(check.errors[0] || '该维度规则尚未配置完整，请点「编辑」补充后再开启');
    }
    await this.saveRule({
      id: rec.id,
      rule_set_id: rec.rule_set_id,
      enabled: rec.enabled,
      normalized: check.normalized,
    });
    return nextVal;
  }

  // ==================== 资产映射 CRUD ====================

  async listAssets() {
    if (this.mode === 'local') {
      try {
        return JSON.parse(localStorage.getItem(LOCAL_ASSETS_KEY) || '[]');
      } catch {
        return [];
      }
    }
    if (!this.assetTable || Object.keys(this.assetFieldMap).length < ASSET_TABLE_COLUMNS.length) {
      return [];
    }

    const assets = [];
    let pageToken = undefined;
    let hasMore = true;

    while (hasMore) {
      const res = await this.assetTable.getRecords({ pageSize: 500, pageToken });
      for (const rec of res?.records || []) {
        const fields = rec.fields || {};
        const getVal = (key) =>
          this.assetFieldMap[key] ? extractText(fields[this.assetFieldMap[key].id]) : '';
        const asset_id = getVal('asset_id');
        const advertiser_name = getVal('advertiser_name');
        const region = getVal('region');
        const campaign_name = getVal('campaign_name');
        const product_name = getVal('product_name');
        const advertiser_id = getVal('advertiser_id');
        const store_id = getVal('store_id');
        const campaign_id = getVal('campaign_id');
        const spu_id = getVal('spu_id');
        const feishu_chat_id = getVal('feishu_chat_id');
        const remark = getVal('remark');
        const updated_at = getVal('updated_at');
        const enabledVal = this.assetFieldMap.enabled
          ? fields[this.assetFieldMap.enabled.id]
          : true;

        if (!asset_id && !advertiser_name && !campaign_id && !spu_id) continue;

        assets.push({
          id: rec.recordId,
          asset_id: asset_id || rec.recordId,
          advertiser_name,
          region,
          campaign_name,
          product_name,
          advertiser_id,
          store_id,
          campaign_id,
          spu_id,
          feishu_chat_id,
          enabled: Boolean(enabledVal),
          remark,
          updated_at,
        });
      }
      hasMore = Boolean(res?.hasMore && res?.pageToken);
      pageToken = res?.pageToken;
    }
    return assets;
  }

  async saveAsset(assetObj) {
    if (!this.isAdmin()) {
      throw new Error('仅管理员以上权限可保存资产映射');
    }
    const assetId =
      assetObj.asset_id ||
      `ast_${Date.now().toString(36).slice(-5)}${Math.random().toString(36).slice(2, 4)}`;
    const nowStr = formatBeijingNow();
    const clean = {
      ...assetObj,
      asset_id: assetId,
      enabled: Boolean(assetObj.enabled),
      updated_at: nowStr,
    };

    if (this.mode === 'local') {
      const list = await this.listAssets();
      if (assetObj.id) {
        localStorage.setItem(
          LOCAL_ASSETS_KEY,
          JSON.stringify(list.map((a) => (a.id === assetObj.id ? { ...clean, id: assetObj.id } : a)))
        );
        return { recordId: assetObj.id, assetId };
      } else {
        const newRecId = uid('local_ast');
        localStorage.setItem(
          LOCAL_ASSETS_KEY,
          JSON.stringify([{ ...clean, id: newRecId }, ...list])
        );
        return { recordId: newRecId, assetId };
      }
    }

    const makeVal = (fieldType, str) =>
      fieldType === FieldType.Text ? [{ type: 'text', text: String(str ?? '') }] : String(str ?? '');

    const fields = {};
    const setText = (key, val) => {
      if (this.assetFieldMap[key]) {
        fields[this.assetFieldMap[key].id] = makeVal(this.assetFieldMap[key].type, val);
      }
    };
    setText('asset_id', assetId);
    setText('advertiser_name', clean.advertiser_name);
    setText('region', clean.region);
    setText('campaign_name', clean.campaign_name);
    setText('product_name', clean.product_name);
    setText('advertiser_id', clean.advertiser_id);
    setText('store_id', clean.store_id);
    setText('campaign_id', clean.campaign_id);
    setText('spu_id', clean.spu_id);
    setText('feishu_chat_id', clean.feishu_chat_id);
    setText('remark', clean.remark);
    setText('updated_at', nowStr);
    if (this.assetFieldMap.enabled) {
      fields[this.assetFieldMap.enabled.id] = Boolean(clean.enabled);
    }

    if (assetObj.id) {
      await this.assetTable.setRecord(assetObj.id, { fields });
      return { recordId: assetObj.id, assetId };
    }
    const newRecId = await this.assetTable.addRecord({ fields });
    return { recordId: newRecId, assetId };
  }

  async toggleAssetEnabled(recordId, enabled) {
    if (!this.isAdmin()) {
      throw new Error('仅管理员以上权限可管理资产映射');
    }
    const nowStr = formatBeijingNow();
    if (this.mode === 'local') {
      const list = await this.listAssets();
      localStorage.setItem(
        LOCAL_ASSETS_KEY,
        JSON.stringify(list.map((a) => (a.id === recordId ? { ...a, enabled: Boolean(enabled), updated_at: nowStr } : a)))
      );
      return;
    }
    await this.assetTable.setRecord(recordId, {
      fields: {
        [this.assetFieldMap.enabled.id]: Boolean(enabled),
        [this.assetFieldMap.updated_at.id]: [{ type: 'text', text: nowStr }],
      },
    });
  }

  async bindTaskAsset(taskRecordId, assetId) {
    if (!this.isAdmin()) {
      throw new Error('仅管理员以上权限可绑定资产映射');
    }
    if (!taskRecordId || !assetId) return;
    const nowStr = formatBeijingNow();
    if (this.mode === 'local') {
      const list = await this.listTasks();
      localStorage.setItem(
        LOCAL_TASKS_KEY,
        JSON.stringify(
          list.map((t) => (t.id === taskRecordId ? { ...t, asset_id: assetId, updated_at: nowStr } : t))
        )
      );
      return;
    }
    if (!this.systemFieldMap.asset_id) return;
    await this.taskTable.setRecord(taskRecordId, {
      fields: {
        [this.systemFieldMap.asset_id.id]: [{ type: 'text', text: String(assetId) }],
        [this.systemFieldMap.updated_at.id]: [{ type: 'text', text: nowStr }],
      },
    });
  }

  async deleteAsset(recordId) {
    if (!this.isAdmin()) {
      throw new Error('仅管理员以上权限可删除资产映射');
    }
    if (this.mode === 'local') {
      const list = await this.listAssets();
      localStorage.setItem(LOCAL_ASSETS_KEY, JSON.stringify(list.filter((a) => a.id !== recordId)));
      return;
    }
    await this.assetTable.deleteRecord(recordId);
  }
}

export const bitableService = new BitableService();


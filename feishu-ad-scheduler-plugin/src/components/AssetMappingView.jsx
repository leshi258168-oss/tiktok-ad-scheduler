import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Copy,
  Database,
  Edit3,
  KeyRound,
  Link2,
  MessageSquare,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import ComboInput from './ComboInput.jsx';
import { ASSET_TABLE_COLUMNS } from '../services/bitableService.js';
import { validateAssetRecord } from '../utils/assetValidator.js';

function extractTaskBizNames(task, hierarchyFields = []) {
  const vals = task?.hierarchy_values || {};
  const byName = {};
  const ordered = [];
  hierarchyFields.forEach((hf) => {
    const v = (vals[hf.field_id] || '').trim();
    byName[hf.name] = v;
    ordered.push(v);
  });
  return {
    advertiser_name: byName['广告户'] ?? ordered[0] ?? '',
    region: byName['站点'] ?? ordered[1] ?? '',
    campaign_name: byName['广告组'] ?? ordered[2] ?? '',
    product_name: byName['商品'] ?? ordered[3] ?? '',
  };
}

function formatCompactUpdatedAt(str) {
  const s = String(str || '').trim();
  if (!s) return '—';
  const m = s.match(/^\d{4}-(\d{2}-\d{2})\s+(\d{2}:\d{2})/);
  return m ? `${m[1]} ${m[2]}` : s;
}

export default function AssetMappingView({
  assets = [],
  tasks = [],
  isAdmin = true,
  hierarchyFields = [],
  missingAssetColumns = [],
  hasAssetTable = true,
  loading = false,
  saving = false,
  onInitAssetTable,
  onSaveAsset,
  onToggleAsset,
  onDeleteAsset,
}) {
  const [subView, setSubView] = useState('list'); // list | form
  const [searchText, setSearchText] = useState('');
  const [expandedAssetMap, setExpandedAssetMap] = useState({});
  const [editingId, setEditingId] = useState(null);
  const [selectedTaskId, setSelectedTaskId] = useState('');
  const [form, setForm] = useState({
    asset_id: '',
    advertiser_name: '',
    region: '',
    campaign_name: '',
    product_name: '',
    advertiser_id: '',
    store_id: '',
    campaign_id: '',
    spu_id: '',
    feishu_chat_id: '',
    enabled: true,
    remark: '',
  });

  const taskBizList = useMemo(
    () =>
      tasks
        .map((t) => ({
          id: t.id,
          asset_id: t.asset_id || '',
          ...extractTaskBizNames(t, hierarchyFields),
        }))
        .filter((x) => x.advertiser_name || x.region || x.campaign_name || x.product_name),
    [tasks, hierarchyFields]
  );

  // 合并「定时编排」与「资产映射」中的业务名，并按当前已填上级字段做级联联想
  const allCombinedBiz = useMemo(() => {
    const fromAssets = assets.map((a) => ({
      advertiser_name: a.advertiser_name || '',
      region: a.region || '',
      campaign_name: a.campaign_name || '',
      product_name: a.product_name || '',
    }));
    return [...taskBizList, ...fromAssets];
  }, [taskBizList, assets]);

  const getScopedOptions = (key) => {
    const adv = form.advertiser_name.trim();
    const reg = form.region.trim();
    const camp = form.campaign_name.trim();

    const scoped = allCombinedBiz.filter((item) => {
      if (key === 'region' && adv && item.advertiser_name && item.advertiser_name !== adv) return false;
      if (key === 'campaign_name') {
        if (adv && item.advertiser_name && item.advertiser_name !== adv) return false;
        if (reg && item.region && item.region !== reg) return false;
      }
      if (key === 'product_name') {
        if (adv && item.advertiser_name && item.advertiser_name !== adv) return false;
        if (reg && item.region && item.region !== reg) return false;
        if (camp && item.campaign_name && item.campaign_name !== camp) return false;
      }
      return true;
    });

    // 级联命中项排在前面，全量已有项兜底
    return [
      ...scoped.map((x) => x[key]).filter(Boolean),
      ...allCombinedBiz.map((x) => x[key]).filter(Boolean),
    ];
  };

  const usageCountMap = useMemo(() => {
    const map = {};
    tasks.forEach((t) => {
      if (t.asset_id) {
        map[t.asset_id] = (map[t.asset_id] || 0) + 1;
      }
    });
    return map;
  }, [tasks]);

  const filteredAssets = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) return assets;
    return assets.filter((a) =>
      [
        a.asset_id,
        a.advertiser_name,
        a.region,
        a.campaign_name,
        a.product_name,
        a.advertiser_id,
        a.store_id,
        a.campaign_id,
        a.spu_id,
        a.feishu_chat_id,
        a.remark,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [assets, searchText]);

  const validation = useMemo(() => validateAssetRecord(form), [form]);

  const toggleAssetExpand = (id) => {
    setExpandedAssetMap((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const allAssetsExpanded = useMemo(
    () => filteredAssets.length > 0 && filteredAssets.every((a) => Boolean(expandedAssetMap[a.id])),
    [filteredAssets, expandedAssetMap]
  );

  const handleToggleExpandAllAssets = () => {
    if (allAssetsExpanded) {
      setExpandedAssetMap({});
    } else {
      const next = {};
      filteredAssets.forEach((a) => {
        next[a.id] = true;
      });
      setExpandedAssetMap(next);
    }
  };

  const openCreate = () => {
    setEditingId(null);
    setSelectedTaskId('');
    setForm({
      asset_id: '',
      advertiser_name: '',
      region: '',
      campaign_name: '',
      product_name: '',
      advertiser_id: '',
      store_id: '',
      campaign_id: '',
      spu_id: '',
      feishu_chat_id: '',
      enabled: true,
      remark: '',
    });
    setSubView('form');
  };

  const openEdit = (rec, asCopy = false) => {
    setEditingId(asCopy ? null : rec.id);
    setSelectedTaskId('');
    setForm({
      asset_id: asCopy ? '' : rec.asset_id,
      advertiser_name: rec.advertiser_name || '',
      region: rec.region || '',
      campaign_name: asCopy ? '' : rec.campaign_name || '',
      product_name: asCopy ? '' : rec.product_name || '',
      advertiser_id: rec.advertiser_id || '',
      store_id: rec.store_id || '',
      campaign_id: asCopy ? '' : rec.campaign_id || '',
      spu_id: asCopy ? '' : rec.spu_id || '',
      feishu_chat_id: rec.feishu_chat_id || '',
      enabled: rec.enabled ?? true,
      remark: rec.remark || '',
    });
    setSubView('form');
  };

  const handlePickFromTask = (taskId) => {
    setSelectedTaskId(taskId);
    const hit = taskBizList.find((x) => x.id === taskId);
    if (!hit) return;
    setForm((prev) => ({
      ...prev,
      advertiser_name: hit.advertiser_name,
      region: hit.region,
      campaign_name: hit.campaign_name,
      product_name: hit.product_name,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validation.valid) return;
    const ok = await onSaveAsset({
      id: editingId,
      linkedTaskId: selectedTaskId || '',
      ...validation.normalized,
    });
    if (ok) setSubView('list');
  };

  const handleDeleteClick = (rec) => {
    const usedBy = usageCountMap[rec.asset_id] || 0;
    const warnMsg =
      usedBy > 0
        ? `警告：当前有 ${usedBy} 条定时编排任务正在绑定「${rec.advertiser_name} / ${rec.campaign_name}」(${rec.asset_id})！删除后这些任务将无法映射 TikTok ID，仍要删除吗？`
        : `确认删除资产映射「${rec.advertiser_name} / ${rec.campaign_name}」？`;
    if (!window.confirm(warnMsg)) return;
    onDeleteAsset(rec);
  };

  if (!hasAssetTable || missingAssetColumns.length > 0) {
    return (
      <main className="main-content">
        <div className="init-card">
          <div className="init-icon">
            <Database size={22} />
          </div>
          <h2>初始化「资产映射」数据表</h2>
          <p className="muted">
            将自动在飞书多维表格中创建「资产映射」表（所有 TikTok ID 均建为文本列，防止 19 位长数字精度丢失；密钥只放服务端 .env，绝不进飞书）：
          </p>
          <div className="col-tags">
            {ASSET_TABLE_COLUMNS.map((c) => (
              <span key={c.key} className="col-tag is-missing">
                {c.name}
              </span>
            ))}
          </div>
          <button
            type="button"
            className="btn-primary full-width"
            onClick={onInitAssetTable}
            disabled={saving}
          >
            {saving ? '正在初始化...' : '一键初始化资产映射表'}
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
            <span className="stat-label">资产映射</span>
            <strong className="stat-val">{assets.length}</strong>
          </div>
          <div className="stat-divider" />
          <div className="stat-item">
            <span className="stat-label">启用中</span>
            <strong className="stat-val is-active">
              {assets.filter((a) => a.enabled).length}
            </strong>
          </div>
          <div className="stat-spacer" />
          {filteredAssets.length > 0 && (
            <button
              type="button"
              className="btn-secondary sm"
              onClick={handleToggleExpandAllAssets}
              title={allAssetsExpanded ? '收起全部资产' : '展开全部资产'}
            >
              {allAssetsExpanded ? <ChevronsDownUp size={13} /> : <ChevronsUpDown size={13} />}
              {allAssetsExpanded ? '收起' : '展开'}
            </button>
          )}
          <button type="button" className="btn-primary" onClick={openCreate}>
            <Plus size={15} /> 新建资产映射
          </button>
        </div>

        <section className="filter-panel">
          <div className="search-box">
            <Search size={14} className="search-icon" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="检索业务名、资产ID、campaign_id、spu_id 或群ID..."
            />
          </div>
        </section>

        {loading ? (
          <div className="empty-box">正在同步资产映射数据...</div>
        ) : filteredAssets.length === 0 ? (
          <div className="empty-box">
            <div className="empty-icon">
              <KeyRound size={22} />
            </div>
            <p>{searchText.trim() ? '没有匹配的资产映射' : '还没有配置任何 TikTok 资产映射'}</p>
            <button type="button" className="btn-primary" onClick={openCreate}>
              <Plus size={14} /> 新增第一条资产映射
            </button>
          </div>
        ) : (
          <div className="task-list">
            {filteredAssets.map((rec) => {
              const usedBy = usageCountMap[rec.asset_id] || 0;
              const isExpanded = Boolean(expandedAssetMap[rec.id]);
              return (
                <article
                  key={rec.id}
                  className={`task-card strategy-card ${!rec.enabled ? 'is-disabled' : ''} ${
                    isExpanded ? 'is-expanded' : 'is-collapsed'
                  }`}
                >
                  <div className="task-accent is-asset" />
                  <div className="task-body strategy-card-body">
                    <div
                      className="strategy-collapse-head"
                      onClick={() => toggleAssetExpand(rec.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          toggleAssetExpand(rec.id);
                        }
                      }}
                    >
                      <span className="collapse-chevron">
                        {isExpanded ? <ChevronDown size={17} /> : <ChevronRight size={17} />}
                      </span>
                      <div className="task-collapse-title-group">
                        <span className="strategy-collapse-title">{rec.product_name || '未命名商品'}</span>
                        <span className={`usage-chip ${usedBy > 0 ? 'is-used' : ''}`}>
                          已绑 {usedBy} 任务
                        </span>
                      </div>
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
                        <label className="switch">
                          <input
                            type="checkbox"
                            checked={Boolean(rec.enabled)}
                            onChange={() => onToggleAsset(rec)}
                          />
                          <span className="slider" />
                        </label>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="strategy-expand-body">
                        <div className="task-path">
                          <span className="path-chip">{rec.advertiser_name || '—'}</span>
                          <span className="path-sep">/</span>
                          <span className="path-chip">{rec.region || '—'}</span>
                          <span className="path-sep">/</span>
                          <span className="path-chip">{rec.campaign_name || '—'}</span>
                          {rec.remark && <span className="path-chip">{rec.remark}</span>}
                        </div>

                        <div className="asset-id-grid mono-num">
                          <div className="asset-id-cell">
                            <span className="asset-id-k">advertiser_id</span>
                            <span className="asset-id-v">{rec.advertiser_id || '—'}</span>
                          </div>
                          <div className="asset-id-cell">
                            <span className="asset-id-k">store_id</span>
                            <span className="asset-id-v">{rec.store_id || '—'}</span>
                          </div>
                          <div className="asset-id-cell">
                            <span className="asset-id-k">campaign_id</span>
                            <span className="asset-id-v">{rec.campaign_id || '—'}</span>
                          </div>
                          <div className="asset-id-cell">
                            <span className="asset-id-k">spu_id</span>
                            <span className="asset-id-v">{rec.spu_id || '—'}</span>
                          </div>
                        </div>

                        {rec.feishu_chat_id && (
                          <div className="asset-chat-line mono-num">
                            <MessageSquare size={12} />
                            <span>通知群：{rec.feishu_chat_id}</span>
                          </div>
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
                            {isAdmin && (
                              <button
                                type="button"
                                className="text-btn is-danger"
                                onClick={() => handleDeleteClick(rec)}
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
    );
  }

  return (
    <form className="editor-shell" onSubmit={handleSubmit}>
      <div className="main-content editor-scroll">
        <div className="sub-back-bar">
          <button type="button" className="back-link-btn" onClick={() => setSubView('list')}>
            <ArrowLeft size={14} /> 返回资产列表
          </button>
          <span className="sub-back-title">{editingId ? '编辑资产映射' : '新建资产映射'}</span>
        </div>

        <section className="step-card">
          <div className="step-head">
            <div className="step-head-left">
              <div>
                <div className="section-title">业务展示名称</div>
                <div className="section-hint">已联动「定时编排」已有任务，可直接选任务一键带入或下拉选择</div>
              </div>
            </div>
            <label className="status-toggle-chip">
              <span>{form.enabled ? '启用中' : '已暂停'}</span>
              <span className="switch">
                <input
                  type="checkbox"
                  checked={form.enabled}
                  onChange={(e) => setForm((p) => ({ ...p, enabled: e.target.checked }))}
                />
                <span className="slider" />
              </span>
            </label>
          </div>

          {taskBizList.length > 0 && (
            <div className="asset-bind-box">
              <div className="asset-bind-head">
                <label className="field-label" style={{ marginBottom: 0 }}>
                  <Link2 size={12} style={{ verticalAlign: '-2px', marginRight: 4 }} />
                  从已有定时任务一键带入（保存时自动回绑该任务）
                </label>
              </div>
              <div className="select-wrap">
                <select
                  value={selectedTaskId}
                  onChange={(e) => handlePickFromTask(e.target.value)}
                >
                  <option value="">选择已有定时编排任务（可选）</option>
                  {taskBizList.map((tb) => {
                    const label = [tb.advertiser_name, tb.region, tb.campaign_name, tb.product_name]
                      .filter(Boolean)
                      .join(' / ');
                    return (
                      <option key={tb.id} value={tb.id}>
                        {label}{tb.asset_id ? ` [已绑 ${tb.asset_id}]` : ' [未绑定资产]'}
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>
          )}

          <div className="grid-2">
            <ComboInput
              label="广告户"
              required
              value={form.advertiser_name}
              onChange={(val) => setForm((p) => ({ ...p, advertiser_name: val }))}
              options={getScopedOptions('advertiser_name')}
              placeholder="选择或输入广告户名"
            />
            <ComboInput
              label="站点"
              required
              value={form.region}
              onChange={(val) => setForm((p) => ({ ...p, region: val }))}
              options={getScopedOptions('region')}
              placeholder="如：美国 / US"
            />
            <ComboInput
              label="广告组"
              required
              value={form.campaign_name}
              onChange={(val) => setForm((p) => ({ ...p, campaign_name: val }))}
              options={getScopedOptions('campaign_name')}
              placeholder="选择或输入广告组名"
            />
            <ComboInput
              label="商品"
              required
              value={form.product_name}
              onChange={(val) => setForm((p) => ({ ...p, product_name: val }))}
              options={getScopedOptions('product_name')}
              placeholder="选择或输入商品名"
            />
          </div>
        </section>

        <section className="step-card">
          <div className="step-head">
            <div className="step-head-left">
              <div>
                <div className="section-title">TikTok 数字 ID 映射（文本存储）</div>
                <div className="section-hint">均按纯数字文本校验保存，避免长整型精度丢失；Token 密钥仅存服务端 .env</div>
              </div>
            </div>
          </div>

          <div className="grid-2">
            <div>
              <label className="field-label">
                advertiser_id <span className="req-star">*</span>
              </label>
              <input
                type="text"
                className="std-input mono-num"
                value={form.advertiser_id}
                placeholder="纯数字，如 7123456789012345678"
                onChange={(e) => setForm((p) => ({ ...p, advertiser_id: e.target.value }))}
              />
            </div>
            <div>
              <label className="field-label">
                store_id <span className="req-star">*</span>
              </label>
              <input
                type="text"
                className="std-input mono-num"
                value={form.store_id}
                placeholder="纯数字店铺 ID"
                onChange={(e) => setForm((p) => ({ ...p, store_id: e.target.value }))}
              />
            </div>
            <div>
              <label className="field-label">
                campaign_id <span className="req-star">*</span>
              </label>
              <input
                type="text"
                className="std-input mono-num"
                value={form.campaign_id}
                placeholder="纯数字广告组/计划 ID"
                onChange={(e) => setForm((p) => ({ ...p, campaign_id: e.target.value }))}
              />
            </div>
            <div>
              <label className="field-label">
                spu_id <span className="req-star">*</span>
              </label>
              <input
                type="text"
                className="std-input mono-num"
                value={form.spu_id}
                placeholder="纯数字商品 SPU ID"
                onChange={(e) => setForm((p) => ({ ...p, spu_id: e.target.value }))}
              />
            </div>
          </div>
        </section>

        <section className="step-card">
          <div className="step-head">
            <div className="step-head-left">
              <div>
                <div className="section-title">飞书通知群与备注</div>
                <div className="section-hint">该资产触发排除/拉回告警时推送的目标群</div>
              </div>
            </div>
          </div>

          <div className="grid-2">
            <div>
              <label className="field-label">feishu_chat_id（通知群 ID）</label>
              <input
                type="text"
                className="std-input mono-num"
                value={form.feishu_chat_id}
                placeholder="如 oc_xxxxxxxxxxxx"
                onChange={(e) => setForm((p) => ({ ...p, feishu_chat_id: e.target.value }))}
              />
            </div>
            <div>
              <label className="field-label">备注</label>
              <input
                type="text"
                className="std-input"
                value={form.remark}
                placeholder="可选备注说明"
                onChange={(e) => setForm((p) => ({ ...p, remark: e.target.value }))}
              />
            </div>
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
          {saving ? '保存中...' : editingId ? '保存资产修改' : '保存到资产映射表'}
        </button>
      </footer>
    </form>
  );
}

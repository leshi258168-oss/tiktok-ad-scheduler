import React, { useState } from 'react';
import { ArrowDown, ArrowUp, Plus, ShieldCheck, Trash2, X } from 'lucide-react';

/**
 * 仅创建者可见的「字段编排配置」弹窗：
 * - 按 field_id 绑定，改名同步更新飞书表头且不丢数据
 * - 支持自由增删层级列、调整上下顺序、绑定表中已有列
 */
export default function FieldConfigModal({
  hierarchyFields = [],
  allTextFields = [],
  saving = false,
  onSave,
  onClose,
}) {
  const [rows, setRows] = useState(() =>
    hierarchyFields.map((f, idx) => ({
      uid: `r_${idx}_${f.field_id}`,
      field_id: f.field_id,
      name: f.name,
    }))
  );

  const usedIds = new Set(rows.map((r) => r.field_id).filter(Boolean));
  const unboundTableFields = allTextFields.filter(
    (f) => !usedIds.has(f.field_id) && !(f.isPrimary && f.name === '文本')
  );

  const moveRow = (index, delta) => {
    const target = index + delta;
    if (target < 0 || target >= rows.length) return;
    setRows((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  };

  const updateName = (index, name) => {
    setRows((prev) => prev.map((r, i) => (i === index ? { ...r, name } : r)));
  };

  const removeRow = (index) => {
    if (rows.length <= 1) return;
    setRows((prev) => prev.filter((_, i) => i !== index));
  };

  const addNewRow = () => {
    setRows((prev) => [
      ...prev,
      { uid: `new_${Date.now()}_${Math.random()}`, field_id: null, name: '' },
    ]);
  };

  const bindExistingField = (field) => {
    setRows((prev) => [
      ...prev,
      { uid: `bind_${field.field_id}`, field_id: field.field_id, name: field.name },
    ]);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave(rows.map((r) => ({ field_id: r.field_id, name: r.name })));
  };

  return (
    <div className="modal-mask" onClick={onClose}>
      <div className="modal-card field-cfg-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div className="cfg-head-title">
            <ShieldCheck size={16} className="cfg-shield" />
            <span>编排字段管理（仅创建者可见）</span>
          </div>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={15} />
          </button>
        </div>

        <form className="cfg-body" onSubmit={handleSubmit}>
          <div className="cfg-tip">
            底层按飞书 <code>field_id</code> 绑定：在这里重命名会同步修改飞书表头且<strong>数据不丢失</strong>；新增层级会自动在飞书表建列；移除层级仅取消编排显示，不会删除表格历史数据。
          </div>

          <div className="cfg-list">
            {rows.map((row, idx) => (
              <div key={row.uid} className="cfg-row">
                <span className="cfg-level-tag">第 {idx + 1} 级</span>
                <input
                  type="text"
                  className="cfg-input"
                  value={row.name}
                  placeholder="输入层级列名，如：广告户"
                  onChange={(e) => updateName(idx, e.target.value)}
                  required
                />
                <div className="cfg-row-ops">
                  <button
                    type="button"
                    className="cfg-op-btn"
                    disabled={idx === 0}
                    onClick={() => moveRow(idx, -1)}
                    title="上移"
                  >
                    <ArrowUp size={13} />
                  </button>
                  <button
                    type="button"
                    className="cfg-op-btn"
                    disabled={idx === rows.length - 1}
                    onClick={() => moveRow(idx, 1)}
                    title="下移"
                  >
                    <ArrowDown size={13} />
                  </button>
                  <button
                    type="button"
                    className="cfg-op-btn is-danger"
                    disabled={rows.length <= 1}
                    onClick={() => removeRow(idx)}
                    title="移除该层级"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <button type="button" className="add-slot-dashed" onClick={addNewRow}>
            <Plus size={14} />
            <span>新增一个层级列</span>
          </button>

          {unboundTableFields.length > 0 && (
            <div className="cfg-unbound">
              <div className="cfg-unbound-title">点击直接绑定当前飞书表中已有的其他列：</div>
              <div className="cfg-unbound-chips">
                {unboundTableFields.map((f) => (
                  <button
                    key={f.field_id}
                    type="button"
                    className="preset-chip"
                    onClick={() => bindExistingField(f)}
                  >
                    + {f.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="cfg-footer">
            <button type="button" className="btn-secondary" onClick={onClose} disabled={saving}>
              取消
            </button>
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? '同步中...' : '保存并同步到飞书表'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

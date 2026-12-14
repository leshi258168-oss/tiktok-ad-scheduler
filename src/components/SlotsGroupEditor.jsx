import React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { ALLOWED_INTERVALS, getIntervalMeta } from '../utils/scheduleValidator.js';
import TimeSelect from './TimeSelect.jsx';
import TimelineBar from './TimelineBar.jsx';

/**
 * 可复用的「时段 + 频率」编排组（用于「每天」模式，也独立嵌套在每个「日期范围」下）
 */
export default function SlotsGroupEditor({
  slots = [],
  validation,
  onAddSlot,
  onUpdateSlot,
  onRemoveSlot,
}) {
  return (
    <div className="slots-group">
      <div className="timeline-box">
        <TimelineBar
          slots={slots}
          overlapSegments={validation?.overlapSegments || []}
        />
      </div>

      <div className="slots-list">
        {slots.map((slot, idx) => {
          const errMsg = validation?.slotErrors?.[slot.id];
          const activeMeta = getIntervalMeta(slot.interval_minutes);
          return (
            <div key={slot.id} className={`slot-row ${errMsg ? 'has-error' : ''}`}>
              <div className="slot-row-head">
                <div className="slot-label-group">
                  <i className="slot-dot" style={{ backgroundColor: activeMeta.color }} />
                  <span className="slot-badge-text">时段 {idx + 1}</span>
                </div>

                <div className="time-range-controls">
                  <TimeSelect
                    value={slot.start_time}
                    allow24={false}
                    onChange={(val) => onUpdateSlot(slot.id, { start_time: val })}
                  />
                  <span className="time-sep">至</span>
                  <TimeSelect
                    value={slot.end_time}
                    allow24={true}
                    onChange={(val) => onUpdateSlot(slot.id, { end_time: val })}
                  />
                </div>

                {slots.length > 1 && (
                  <button
                    type="button"
                    className="slot-del"
                    onClick={() => onRemoveSlot(slot.id)}
                    title="删除该时段"
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>

              <div className="freq-row">
                <span className="freq-label">频率</span>
                <div className="segmented-control">
                  {ALLOWED_INTERVALS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      className={`seg-btn ${
                        Number(slot.interval_minutes) === opt.value ? 'is-active' : ''
                      }`}
                      onClick={() => onUpdateSlot(slot.id, { interval_minutes: opt.value })}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {errMsg && <div className="slot-err-text">{errMsg}</div>}
            </div>
          );
        })}
      </div>

      <button type="button" className="add-slot-dashed" onClick={onAddSlot}>
        <Plus size={14} />
        <span>添加执行时段</span>
      </button>
    </div>
  );
}

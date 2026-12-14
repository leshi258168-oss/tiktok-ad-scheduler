import React from 'react';
import { getIntervalMeta, parseTimeToMinutes } from '../utils/scheduleValidator.js';

/**
 * 24小时可视化时间轴（北京时间 00:00 - 24:00）
 */
export default function TimelineBar({ slots = [], overlapSegments = [], compact = false }) {
  const validSegments = slots
    .map((s) => {
      const start = parseTimeToMinutes(s.start_time);
      const end = parseTimeToMinutes(s.end_time);
      if (start === null || end === null || start >= end) return null;
      const meta = getIntervalMeta(s.interval_minutes);
      return {
        start,
        end,
        leftPct: (start / 1440) * 100,
        widthPct: ((end - start) / 1440) * 100,
        color: meta.color,
        title: `${s.start_time}-${s.end_time} · 每${meta.label}`,
      };
    })
    .filter(Boolean);

  return (
    <div className={`timeline-wrap ${compact ? 'is-compact' : ''}`}>
      <div className="timeline-track">
        {[6, 12, 18].map((h) => (
          <div
            key={h}
            className="timeline-gridline"
            style={{ left: `${(h / 24) * 100}%` }}
          />
        ))}

        {validSegments.map((seg, i) => (
          <div
            key={i}
            className="timeline-seg"
            style={{
              left: `${seg.leftPct}%`,
              width: `${Math.max(seg.widthPct, 0.8)}%`,
              backgroundColor: seg.color,
            }}
            title={seg.title}
          />
        ))}

        {overlapSegments.map((ov, i) => (
          <div
            key={`ov-${i}`}
            className="timeline-overlap"
            style={{
              left: `${(ov.startMin / 1440) * 100}%`,
              width: `${Math.max(((ov.endMin - ov.startMin) / 1440) * 100, 1)}%`,
            }}
            title="存在时段重叠"
          />
        ))}
      </div>

      {!compact && (
        <div className="timeline-ticks">
          <span>00:00</span>
          <span>06:00</span>
          <span>12:00</span>
          <span>18:00</span>
          <span>24:00</span>
        </div>
      )}
    </div>
  );
}

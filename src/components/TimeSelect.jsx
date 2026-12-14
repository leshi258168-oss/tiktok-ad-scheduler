import React, { useEffect, useRef, useState } from 'react';
import { Clock } from 'lucide-react';

const HOURS_START = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const HOURS_END = Array.from({ length: 25 }, (_, i) => String(i).padStart(2, '0'));
const MINUTES = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, '0'));

/**
 * 24小时制可视化点选时间控件（支持开始 00:00~23:55，结束 00:00~24:00）
 */
export default function TimeSelect({ value = '07:00', onChange, allow24 = false }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  const [curHour, curMin] = (value || '00:00').split(':');
  const hours = allow24 ? HOURS_END : HOURS_START;

  useEffect(() => {
    const onOutside = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const selectHour = (h) => {
    if (h === '24') {
      onChange('24:00');
      setOpen(false);
    } else {
      const nextMin = curHour === '24' ? '00' : curMin || '00';
      onChange(`${h}:${nextMin}`);
    }
  };

  const selectMin = (m) => {
    if (curHour === '24') {
      onChange('24:00');
    } else {
      onChange(`${curHour || '00'}:${m}`);
    }
    setOpen(false);
  };

  return (
    <div className="time-picker-wrap" ref={wrapRef}>
      <button
        type="button"
        className={`time-picker-trigger ${open ? 'is-open' : ''}`}
        onClick={() => setOpen((v) => !v)}
      >
        <Clock size={13} className="time-picker-icon" />
        <span className="mono-num">{value || '00:00'}</span>
      </button>

      {open && (
        <div className="time-picker-popover">
          <div className="tp-col">
            <div className="tp-col-head">时</div>
            <div className="tp-col-list">
              {hours.map((h) => (
                <button
                  key={h}
                  type="button"
                  className={`tp-item ${h === curHour ? 'is-active' : ''}`}
                  onClick={() => selectHour(h)}
                >
                  {h}
                </button>
              ))}
            </div>
          </div>
          <div className="tp-col">
            <div className="tp-col-head">分</div>
            <div className="tp-col-list">
              {MINUTES.map((m) => {
                const disabled = curHour === '24' && m !== '00';
                return (
                  <button
                    key={m}
                    type="button"
                    disabled={disabled}
                    className={`tp-item ${m === curMin && !disabled ? 'is-active' : ''}`}
                    onClick={() => selectMin(m)}
                  >
                    {m}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

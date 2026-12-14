import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown, Plus } from 'lucide-react';

/**
 * 下拉联想已有项 + 允许直接输入新名称
 */
export default function ComboInput({
  label,
  value,
  onChange,
  options = [],
  placeholder = '',
  required = false,
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const query = (value || '').trim().toLowerCase();
  const uniqueOptions = Array.from(new Set(options.filter(Boolean)));
  const filtered = uniqueOptions.filter((opt) => opt.toLowerCase().includes(query));
  const exactMatch = uniqueOptions.some((opt) => opt.toLowerCase() === query);

  return (
    <div className="combo-field" ref={containerRef}>
      {label && (
        <label className="field-label">
          {label}
          {required && <span className="req-star">*</span>}
        </label>
      )}
      <div className={`combo-input-wrap ${open ? 'is-focused' : ''}`}>
        <input
          type="text"
          className="combo-input"
          value={value}
          placeholder={placeholder}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
          }}
        />
        <button
          type="button"
          className="combo-arrow"
          tabIndex={-1}
          onClick={() => setOpen((v) => !v)}
          aria-label="展开选项"
        >
          <ChevronDown size={14} />
        </button>
      </div>

      {open && (
        <div className="combo-dropdown">
          {filtered.length > 0 ? (
            filtered.map((opt) => (
              <button
                key={opt}
                type="button"
                className={`combo-option ${opt === value ? 'is-selected' : ''}`}
                onMouseDown={(e) => {
                  e.preventDefault();
                  onChange(opt);
                  setOpen(false);
                }}
              >
                <span>{opt}</span>
              </button>
            ))
          ) : (
            !query && <div className="combo-empty">暂无已有项，直接输入即可创建</div>
          )}

          {query && !exactMatch && (
            <button
              type="button"
              className="combo-option combo-create"
              onMouseDown={(e) => {
                e.preventDefault();
                onChange(value.trim());
                setOpen(false);
              }}
            >
              <Plus size={13} />
              <span>使用新名称 “{value.trim()}”</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}

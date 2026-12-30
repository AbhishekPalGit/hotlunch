import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';

function extractText(node) {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(extractText).join('');
  if (React.isValidElement(node)) return extractText(node.props?.children);
  return '';
}

function parseOptionsFromChildren(children, acc = []) {
  React.Children.forEach(children, (child) => {
    if (!child) return;
    if (Array.isArray(child)) {
      parseOptionsFromChildren(child, acc);
      return;
    }
    if (React.isValidElement(child)) {
      if (child.type === React.Fragment) {
        parseOptionsFromChildren(child.props?.children, acc);
      } else if (child.type === 'option') {
        const label = extractText(child.props?.children);
        const val = child.props?.value !== undefined ? child.props.value : label;
        acc.push({
          value: val,
          label,
          disabled: Boolean(child.props?.disabled),
        });
      }
    }
  });
  return acc;
}

export default function CustomSelect({
  value = '',
  onChange,
  options: propOptions,
  children,
  className = '',
  style = {},
  wrapperClassName = '',
  wrapperStyle = {},
  disabled = false,
  placeholder = 'Select...',
  name = '',
  id,
  title,
  minMenuWidth,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const [menuStyle, setMenuStyle] = useState({});
  const triggerRef = useRef(null);
  const menuRef = useRef(null);

  const options = useMemo(() => {
    if (Array.isArray(propOptions)) return propOptions;
    return parseOptionsFromChildren(children);
  }, [propOptions, children]);

  const selectedOption = useMemo(
    () => options.find((opt) => String(opt.value) === String(value)),
    [options, value]
  );

  const displayLabel = selectedOption ? selectedOption.label : (options[0]?.label || placeholder);
  const isPlaceholder = !selectedOption || (String(selectedOption.value) === '' && selectedOption.disabled);

  const updatePosition = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const viewportHeight = window.innerHeight;
    const viewportWidth = window.innerWidth;
    const estimatedMenuHeight = Math.min(264, Math.max(48, options.length * 36 + 14));
    const spaceBelow = viewportHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const openUpward = spaceBelow < estimatedMenuHeight && spaceAbove > spaceBelow;

    const width = Math.max(rect.width, minMenuWidth || 0);
    let left = rect.left;
    if (left + width > viewportWidth - 10) {
      left = Math.max(10, viewportWidth - width - 10);
    }

    const pos = {
      position: 'fixed',
      left: `${left}px`,
      width: `${width}px`,
      zIndex: 99999,
    };

    if (openUpward) {
      pos.bottom = `${viewportHeight - rect.top + 6}px`;
      pos.maxHeight = `${Math.min(264, Math.max(100, spaceAbove - 6))}px`;
    } else {
      pos.top = `${rect.bottom + 6}px`;
      pos.maxHeight = `${Math.min(264, Math.max(100, spaceBelow - 6))}px`;
    }

    setMenuStyle(pos);
  }, [options.length, minMenuWidth]);

  useEffect(() => {
    if (!isOpen) return;
    updatePosition();

    const idx = options.findIndex((opt) => String(opt.value) === String(value) && !opt.disabled);
    setHighlightedIndex(idx >= 0 ? idx : options.findIndex((opt) => !opt.disabled));

    const handleOutsideClick = (e) => {
      if (
        triggerRef.current?.contains(e.target) ||
        menuRef.current?.contains(e.target)
      ) {
        return;
      }
      setIsOpen(false);
    };

    const handleScrollOrResize = (e) => {
      if (menuRef.current && e.target && menuRef.current.contains(e.target)) {
        return;
      }
      updatePosition();
    };

    document.addEventListener('mousedown', handleOutsideClick);
    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('scroll', handleScrollOrResize, true);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, true);
    };
  }, [isOpen, updatePosition, options, value]);

  // Scroll highlighted option into view when opened
  useEffect(() => {
    if (!isOpen || !menuRef.current || highlightedIndex < 0) return;
    const itemEl = menuRef.current.querySelector(`[data-opt-idx="${highlightedIndex}"]`);
    if (itemEl && typeof itemEl.scrollIntoView === 'function') {
      itemEl.scrollIntoView({ block: 'nearest' });
    }
  }, [isOpen, highlightedIndex]);

  const handleSelectOption = (opt) => {
    if (!opt || opt.disabled) return;
    setIsOpen(false);
    if (onChange) {
      onChange({
        target: {
          value: opt.value,
          name,
        },
      });
    }
  };

  const moveHighlight = (direction) => {
    if (options.length === 0) return;
    let next = highlightedIndex;
    for (let i = 0; i < options.length; i++) {
      next = (next + direction + options.length) % options.length;
      if (!options[next].disabled) {
        setHighlightedIndex(next);
        return;
      }
    }
  };

  const handleKeyDown = (e) => {
    if (disabled) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!isOpen) {
        setIsOpen(true);
      } else {
        moveHighlight(1);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!isOpen) {
        setIsOpen(true);
      } else {
        moveHighlight(-1);
      }
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (!isOpen) {
        setIsOpen(true);
      } else if (highlightedIndex >= 0 && options[highlightedIndex]) {
        handleSelectOption(options[highlightedIndex]);
      }
    } else if (e.key === 'Escape' || e.key === 'Tab') {
      setIsOpen(false);
    }
  };

  const triggerClasses = [
    'hl-select-trigger',
    className,
    isOpen ? 'is-open' : '',
    disabled ? 'is-disabled' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={`hl-select-wrap ${wrapperClassName}`.trim()} style={wrapperStyle}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        disabled={disabled}
        title={title || displayLabel}
        className={triggerClasses}
        style={style}
        onClick={() => !disabled && setIsOpen((prev) => !prev)}
        onKeyDown={handleKeyDown}
      >
        <span className={`hl-select-value ${isPlaceholder ? 'is-placeholder' : ''}`}>
          {displayLabel}
        </span>
        <span className={`hl-select-chevron ${isOpen ? 'rotated' : ''}`} aria-hidden="true">
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </span>
      </button>

      {isOpen &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            className="hl-select-menu"
            style={menuStyle}
          >
            {options.length === 0 ? (
              <div className="hl-select-empty">No options available</div>
            ) : (
              options.map((opt, idx) => {
                const isSelected = String(opt.value) === String(value);
                const isHighlighted = idx === highlightedIndex;
                return (
                  <button
                    key={`${String(opt.value)}_${idx}`}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    data-opt-idx={idx}
                    disabled={opt.disabled}
                    className={[
                      'hl-select-option',
                      isSelected ? 'is-selected' : '',
                      isHighlighted ? 'is-highlighted' : '',
                      opt.disabled ? 'is-disabled' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    onMouseEnter={() => !opt.disabled && setHighlightedIndex(idx)}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handleSelectOption(opt);
                    }}
                  >
                    <span className="hl-select-option-label">{opt.label}</span>
                    {isSelected && (
                      <svg
                        className="hl-select-check"
                        width="14"
                        height="14"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.6"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    )}
                  </button>
                );
              })
            )}
          </div>,
          document.body
        )}
    </div>
  );
}

"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";

import Icon, { type IconName } from "./Icon";

export type SelectOption = {
  value: string;
  label: string;
  icon?: IconName;
};

type SelectProps = {
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  label: string;
  className?: string;
};

export default function Select({
  value,
  options,
  onChange,
  label,
  className = "",
}: SelectProps) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const listId = useId();
  const current = options.find((option) => option.value === value);

  useEffect(() => {
    if (open) {
      setActive(
        Math.max(0, options.findIndex((option) => option.value === value)),
      );
    }
  }, [open]);

  useEffect(() => {
    if (open) {
      root.current
        ?.querySelector('[data-active="true"]')
        ?.scrollIntoView({ block: "nearest" });
    }
  }, [active, open]);

  const pick = (option: SelectOption) => {
    onChange(option.value);
    setOpen(false);
    button.current?.focus();
  };

  function onKeyDown(event: KeyboardEvent) {
    const last = options.length - 1;

    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();

      if (!open) {
        setOpen(true);
        return;
      }

      setActive((index) =>
        event.key === "ArrowDown"
          ? Math.min(last, index + 1)
          : Math.max(0, index - 1),
      );
    } else if (event.key === "Home" && open) {
      event.preventDefault();
      setActive(0);
    } else if (event.key === "End" && open) {
      event.preventDefault();
      setActive(last);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();

      if (open) pick(options[active]);
      else setOpen(true);
    } else if (event.key === "Escape" && open) {
      event.preventDefault();
      setOpen(false);
    } else if (event.key === "Tab") {
      setOpen(false);
    }
  }

  return (
    <div
      ref={root}
      className={`sel ${open ? "open" : ""} ${className}`}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node)) {
          setOpen(false);
        }
      }}
    >
      <button
        ref={button}
        type="button"
        className="sel-btn"
        role="combobox"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((state) => !state)}
        onKeyDown={onKeyDown}
      >
        {current?.icon && <Icon name={current.icon} size={18} />}
        <span>{current?.label ?? ""}</span>
        <Icon name="chevron" size={14} />
      </button>

      {open && (
        <ul
          id={listId}
          role="listbox"
          className="sel-list"
          onMouseDown={(event) => event.preventDefault()}
        >
          {options.map((option, index) => (
            <li
              key={option.value}
              role="option"
              aria-selected={option.value === value}
              data-active={index === active}
              onMouseEnter={() => setActive(index)}
              onClick={() => pick(option)}
            >
              {option.icon && <Icon name={option.icon} size={18} />}
              <span>{option.label}</span>
              {option.value === value && <Icon name="check" size={16} />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

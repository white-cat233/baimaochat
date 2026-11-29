import { useEffect, useState } from "react";
import type { ReactNode } from "react";

/* ── 按钮 ──────────────────────────────────────────────── */

type BtnVariant = "default" | "primary" | "ghost" | "danger";

export function Button({
  children,
  onClick,
  variant = "default",
  size,
  block,
  disabled,
  title,
  type = "button",
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: BtnVariant;
  size?: "sm";
  block?: boolean;
  disabled?: boolean;
  title?: string;
  type?: "button" | "submit";
}) {
  const cls = [
    "btn",
    variant !== "default" ? variant : "",
    size ?? "",
    block ? "block" : "",
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <button className={cls} onClick={onClick} disabled={disabled} title={title} type={type}>
      {children}
    </button>
  );
}

/* ── 表单 ──────────────────────────────────────────────── */

export function Field({
  label,
  hint,
  children,
}: {
  label: ReactNode;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="field">
      <span className="label">
        {label}
        {hint ? <span className="hint">{hint}</span> : null}
      </span>
      {children}
    </label>
  );
}

export function Slider({
  label,
  value,
  min = 0,
  max = 10,
  step = 1,
  suffix,
  hint,
  onChange,
}: {
  label: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  suffix?: string;
  /** 鼠标悬停在问号上时的说明 */
  hint?: string;
  onChange: (v: number) => void;
}) {
  return (
    <div className="slider">
      <div className="slider-head">
        <span>
          {label}
          {hint ? (
            <span className="q" title={hint} aria-label={hint}>
              ?
            </span>
          ) : null}
        </span>
        <b>
          {value}
          {suffix ?? ""}
        </b>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-label={label}
      />
    </div>
  );
}

export function Check({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  children: ReactNode;
}) {
  return (
    <label className="check">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{children}</span>
    </label>
  );
}

/* ── 容器 ──────────────────────────────────────────────── */

export function Panel({
  title,
  actions,
  children,
  flush,
}: {
  title?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  flush?: boolean;
}) {
  return (
    <section className="panel">
      {title || actions ? (
        <header className="panel-head">
          {title ? <h2>{title}</h2> : null}
          {actions ? (
            <>
              <span className="spacer" />
              {actions}
            </>
          ) : null}
        </header>
      ) : null}
      <div className={flush ? "panel-body flush" : "panel-body"}>{children}</div>
    </section>
  );
}

export function Empty({ icon = "◌", title, desc }: { icon?: string; title: string; desc?: string }) {
  return (
    <div className="empty">
      <div className="big">{icon}</div>
      <div>{title}</div>
      {desc ? <div className="note">{desc}</div> : null}
    </div>
  );
}

/* ── 小件 ──────────────────────────────────────────────── */

export function Tag({
  children,
  tone,
}: {
  children: ReactNode;
  tone?: "accent" | "ok" | "warn" | "danger";
}) {
  return <span className={tone ? `tag ${tone}` : "tag"}>{children}</span>;
}

export function Meter({ label, value, max = 10 }: { label: string; value: number; max?: number }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div className="meter">
      <div className="meter-head">
        <span>{label}</span>
        <b>
          {value}/{max}
        </b>
      </div>
      <div className="meter-bar">
        <div className="meter-fill" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

/* ── 危险操作确认 ──────────────────────────────────────── */

export function ConfirmDialog({
  title,
  desc,
  confirmLabel,
  countdownSeconds = 3,
  skip,
  onSkipChange,
  hideSkip,
  onConfirm,
  onCancel,
}: {
  title: string;
  desc?: ReactNode;
  confirmLabel: string;
  /** 几秒后才能点确认 */
  countdownSeconds?: number;
  /** 「本次启动不再提示」勾选状态 */
  skip: boolean;
  onSkipChange: (v: boolean) => void;
  /** 不给「不再提示」的选项（不可撤销的操作专用） */
  hideSkip?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const [left, setLeft] = useState(countdownSeconds);

  useEffect(() => {
    if (left <= 0) return;
    const id = setTimeout(() => setLeft((v) => v - 1), 1000);
    return () => clearTimeout(id);
  }, [left]);

  // 挂载时锁滚动，避免背景跟着动
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  return (
    <div
      className="modal-mask"
      onClick={onCancel}
      onKeyDown={(e) => {
        if (e.key === "Escape") onCancel();
      }}
    >
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <h3>{title}</h3>
        {desc ? <div className="modal-desc">{desc}</div> : null}

        {hideSkip ? null : (
          <label className="check">
            <input
              type="checkbox"
              checked={skip}
              onChange={(e) => onSkipChange(e.target.checked)}
            />
            <span>本次启动不再提示</span>
          </label>
        )}

        <div className="modal-actions">
          <Button variant="ghost" onClick={onCancel}>
            取消
          </Button>
          <Button variant="danger" disabled={left > 0} onClick={onConfirm}>
            {left > 0 ? `${confirmLabel}（${left}）` : confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}

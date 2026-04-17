import { Moon, Sun } from "lucide-react";

interface HeaderProps {
  isDark: boolean;
  onToggleDark: () => void;
}

export function Header({ isDark, onToggleDark }: HeaderProps) {
  return (
    <header
      style={{
        backgroundColor: isDark ? "#000000" : "#f5f5f0",
        borderBottom: `1px solid ${isDark ? "rgba(255,255,255,0.1)" : "rgba(0,0,0,0.15)"}`,
        position: "sticky",
        top: "4px",
        zIndex: 40,
        display: "flex",
        alignItems: "flex-start",
        justifyContent: "space-between",
        padding: "6px 8px",
      }}
      data-ocid="header"
    >
      <img
        src="/assets/images/logo.svg"
        alt="Based Mining"
        style={{
          maxHeight: "80px",
          width: "auto",
          objectFit: "contain",
          mixBlendMode: isDark ? "screen" : "multiply",
        }}
      />

      <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
        {/* Live indicator */}
        <div style={{ display: "flex", alignItems: "center", gap: "5px" }}>
          <span
            className="pulsing-dot"
            style={{
              width: "7px",
              height: "7px",
              borderRadius: "50%",
              backgroundColor: "#22c55e",
              display: "inline-block",
            }}
          />
          <span
            style={{
              fontFamily: "var(--font-mono, monospace)",
              fontSize: "9px",
              letterSpacing: "3px",
              textTransform: "uppercase",
              color: "#22c55e",
              fontWeight: 700,
            }}
          >
            LIVE
          </span>
        </div>

        {/* Dark mode toggle */}
        <button
          type="button"
          data-ocid="dark_mode.toggle"
          onClick={onToggleDark}
          aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
          style={{
            background: "none",
            border: `1px solid ${isDark ? "rgba(255,255,255,0.1)" : "rgba(0,0,0,0.15)"}`,
            cursor: "pointer",
            padding: "5px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: isDark ? "#ffffff" : "#000000",
            borderRadius: 0,
          }}
        >
          {isDark ? (
            <Sun size={14} strokeWidth={2} />
          ) : (
            <Moon size={14} strokeWidth={2} />
          )}
        </button>
      </div>
    </header>
  );
}

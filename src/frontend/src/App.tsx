import { useEffect, useState } from "react";
import { Header } from "./components/Header";
import { CalculatorPage } from "./pages/CalculatorPage";

function App() {
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem("dark-mode") === "true";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle("dark", isDark);
    document.body.style.backgroundColor = isDark ? "#000000" : "#f5f5f0";
    try {
      localStorage.setItem("dark-mode", String(isDark));
    } catch {
      // ignore
    }
  }, [isDark]);

  return (
    <div
      style={{
        minHeight: "100dvh",
        backgroundColor: isDark ? "#000000" : "#f5f5f0",
        color: isDark ? "#ffffff" : "#000000",
      }}
    >
      {/* Fixed 4px blue top bar */}
      <div
        style={{
          position: "fixed",
          top: 0,
          left: 0,
          right: 0,
          height: "4px",
          backgroundColor: "#0000FF",
          zIndex: 50,
        }}
      />

      {/* Grid background — fixed, behind all content */}
      <div
        style={{
          position: "fixed",
          inset: 0,
          zIndex: 0,
          pointerEvents: "none",
          backgroundImage: isDark
            ? "repeating-linear-gradient(0deg, rgba(255,255,255,0.06) 0px, rgba(255,255,255,0.06) 1px, transparent 1px, transparent 40px), repeating-linear-gradient(90deg, rgba(255,255,255,0.06) 0px, rgba(255,255,255,0.06) 1px, transparent 1px, transparent 40px)"
            : "repeating-linear-gradient(0deg, rgba(0,0,0,0.07) 0px, rgba(0,0,0,0.07) 1px, transparent 1px, transparent 40px), repeating-linear-gradient(90deg, rgba(0,0,0,0.07) 0px, rgba(0,0,0,0.07) 1px, transparent 1px, transparent 40px)",
          backgroundSize: "40px 40px",
        }}
      />

      {/* Content above grid */}
      <div style={{ position: "relative", zIndex: 1 }}>
        <Header isDark={isDark} onToggleDark={() => setIsDark((d) => !d)} />
        <main
          style={{
            maxWidth: "600px",
            margin: "0 auto",
            paddingTop: "0",
            paddingLeft: "16px",
            paddingRight: "16px",
            paddingBottom: "48px",
          }}
          data-ocid="calculator.page"
        >
          <CalculatorPage isDark={isDark} />
        </main>
      </div>
    </div>
  );
}

export default App;

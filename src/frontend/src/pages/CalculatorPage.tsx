import { useCallback, useEffect, useRef, useState } from "react";
import {
  bestFitUnit,
  formatExpectedTime,
  formatHashrate,
  formatOdds,
  getUnitMultiplier,
  useCalculator,
} from "../hooks/useCalculator";
import { useDeepLink } from "../hooks/useDeepLink";
import { useLiveData, useMinerLookup } from "../hooks/useLiveData";
import type { HashUnit, MinerStats } from "../types";

const UNITS: HashUnit[] = ["MH/s", "GH/s", "TH/s", "PH/s", "EH/s"];
const LOG_MIN = Math.log10(1e6);
const LOG_MAX = Math.log10(1e16);

interface SimResult {
  blocksFound: number;
  totalBtc: number;
  bestStreak: number;
  worstStreak: number;
  dailyEarnings: number[];
}

interface Props {
  isDark: boolean;
}

export function CalculatorPage({ isDark }: Props) {
  const liveData = useLiveData();
  const deepLink = useDeepLink();
  const minerLookup = useMinerLookup();

  const [btcAddress, setBtcAddress] = useState(() => {
    try {
      return localStorage.getItem("btcAddress") ?? "";
    } catch {
      return "";
    }
  });
  const [hashrate, setHashrate] = useState(deepLink.hash ?? 10);
  const [unit, setUnit] = useState<HashUnit>(deepLink.unit ?? "TH/s");
  const [hasCalculated, setHasCalculated] = useState(!!deepLink.hash);
  const [simRunning, setSimRunning] = useState(false);
  const [simResult, setSimResult] = useState<SimResult | null>(null);
  const [copied, setCopied] = useState(false);
  const [minerStats, setMinerStats] = useState<MinerStats | null>(null);

  const oddsNumberRef = useRef<HTMLSpanElement>(null);
  const [oddsFontSize, setOddsFontSize] = useState(72);

  const network = liveData.networkStatus;
  const pool = liveData.poolStatus;
  const price = liveData.btcPrice;

  const odds = useCalculator(
    hashrate,
    unit,
    network?.network_hashrate ?? null,
    network?.height ?? null,
  );

  // oddsFormatted drives re-render which triggers the effect below
  const oddsFormatted = odds ? formatOdds(odds.soloOdds) : null;
  void oddsFormatted; // used as render trigger

  // Auto-scale odds number — runs after render when odds text changes
  useEffect(() => {
    const el = oddsNumberRef.current;
    if (!el) return;
    const container = el.parentElement;
    if (!container) return;
    const availW = container.clientWidth - 16;
    const textW = el.scrollWidth;
    if (textW > availW) {
      setOddsFontSize((f) => Math.max(18, Math.round(f * (availW / textW))));
    } else if (textW < availW * 0.85) {
      setOddsFontSize((f) => Math.min(72, Math.round(f * 1.1)));
    }
  });

  // Persist BTC address to localStorage
  useEffect(() => {
    try {
      localStorage.setItem("btcAddress", btcAddress);
    } catch {
      /* ignore */
    }
  }, [btcAddress]);

  // Logarithmic slider
  const sliderValue = Math.log10(hashrate * getUnitMultiplier(unit));

  function onSliderChange(val: number) {
    const hs = 10 ** val;
    const { value, unit: u } = bestFitUnit(hs);
    setHashrate(Number.parseFloat(value.toFixed(2)));
    setUnit(u);
  }

  const border = isDark
    ? "1px solid rgba(255,255,255,0.1)"
    : "1px solid rgba(0,0,0,0.15)";
  const cardBg = isDark ? "rgba(255,255,255,0.05)" : "rgba(232,232,228,0.6)";
  const mainCardBg = isDark ? "rgba(255,255,255,0.07)" : "#e8e8e4";
  const textColor = isDark ? "#ffffff" : "#000000";
  const mutedColor = isDark ? "rgba(255,255,255,0.4)" : "rgba(0,0,0,0.4)";

  function cardStyle(main = false): React.CSSProperties {
    return {
      border,
      background: main ? mainCardBg : cardBg,
      borderRadius: 0,
      padding: "16px",
      marginBottom: "12px",
    };
  }

  function labelStyle(muted = false): React.CSSProperties {
    return {
      fontFamily: "var(--font-mono, monospace)",
      fontSize: "9px",
      textTransform: "uppercase" as const,
      letterSpacing: "3px",
      color: muted ? mutedColor : textColor,
      display: "block",
      marginBottom: "4px",
    };
  }

  // Diff adjustment calc
  function calcDiffAdjust() {
    if (!network) return null;
    const blocksInPeriod = 2016;
    const blocksSinceAdjust = network.height % blocksInPeriod;
    const pct = Math.round((blocksSinceAdjust / blocksInPeriod) * 100);
    const remaining = blocksInPeriod - blocksSinceAdjust;
    return { pct, remaining };
  }

  // Pool luck
  function poolLuck() {
    if (!pool) return null;
    // Use direct luck field if provided by API
    if (pool.luck !== null && pool.luck !== undefined) {
      // Could be 0-100 percentage or 0-1 fraction
      const lv = pool.luck;
      return Math.round(lv > 1 ? lv : lv * 100);
    }
    // Fallback: derive from accepted/rejected shares ratio
    const total = pool.accepted_shares + pool.rejected_shares;
    if (total === 0) return null;
    return Math.round((pool.accepted_shares / total) * 100);
  }

  async function handleCalculate() {
    const trimmedAddress = btcAddress.trim();
    if (trimmedAddress) {
      // Address provided — fetch miner stats from pool, then use that hashrate
      const stats = await minerLookup.lookup(trimmedAddress);
      if (stats && stats.hashrate > 0) {
        setMinerStats(stats);
        const { value, unit: u } = bestFitUnit(stats.hashrate);
        setHashrate(Number.parseFloat(value.toFixed(2)));
        setUnit(u);
      } else {
        // Keep existing manual input even if address not found
        setMinerStats(null);
      }
    } else {
      // No address — use manual hashrate as-is
      minerLookup.reset();
      setMinerStats(null);
    }
    setHasCalculated(true);
  }

  const isLoading = minerLookup.state.status === "loading";

  const runSimulation = useCallback(() => {
    if (!odds) return;
    setSimRunning(true);
    setTimeout(() => {
      const TOTAL_BLOCKS = 30 * 144;
      let wins = 0;
      let totalBtc = 0;
      let bestStreak = Number.POSITIVE_INFINITY;
      let worstStreak = 0;
      let currentStreak = 0;
      const dailyEarnings = new Array<number>(30).fill(0);

      for (let b = 0; b < TOTAL_BLOCKS; b++) {
        if (Math.random() < odds.p_you) {
          wins++;
          totalBtc += odds.blockReward;
          if (currentStreak > worstStreak) worstStreak = currentStreak;
          if (currentStreak < bestStreak) bestStreak = currentStreak;
          currentStreak = 0;
          dailyEarnings[Math.floor(b / 144)] += odds.blockReward;
        } else {
          currentStreak++;
        }
      }
      if (currentStreak > worstStreak) worstStreak = currentStreak;
      if (bestStreak === Number.POSITIVE_INFINITY) bestStreak = 0;

      setSimResult({
        blocksFound: wins,
        totalBtc,
        bestStreak,
        worstStreak,
        dailyEarnings,
      });
      setSimRunning(false);
    }, 600);
  }, [odds]);

  function formatBtcUsd(btc: number) {
    const usd = price ? btc * price.USD : null;
    if (usd)
      return `${btc.toFixed(4)} BTC ($${Math.round(usd).toLocaleString()})`;
    return `${btc.toFixed(4)} BTC`;
  }

  function shareText() {
    const oddsStr = odds ? formatOdds(odds.soloOdds) : "?";
    return `My solo mining odds:\n1 in ${oddsStr}\n\nHashrate: ${hashrate} ${unit}\n\nCheck yours:\nhttps://basedmining.xyz/calculator?hash=${hashrate}&unit=${encodeURIComponent(unit)}`;
  }

  function copyLink() {
    const url = `https://basedmining.xyz/calculator?hash=${hashrate}&unit=${encodeURIComponent(unit)}`;
    void navigator.clipboard.writeText(url).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  function downloadImage() {
    if (!odds) return;
    const canvas = document.createElement("canvas");
    canvas.width = 800;
    canvas.height = 450;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.fillStyle = "#f5f5f0";
    ctx.fillRect(0, 0, 800, 450);
    ctx.strokeStyle = "rgba(0,0,0,0.07)";
    ctx.lineWidth = 1;
    for (let x = 0; x < 800; x += 80) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 450);
      ctx.stroke();
    }
    for (let y = 0; y < 450; y += 80) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(800, y);
      ctx.stroke();
    }
    ctx.fillStyle = "#0000FF";
    ctx.fillRect(0, 0, 800, 4);
    ctx.strokeStyle = "rgba(0,0,0,0.15)";
    ctx.lineWidth = 1;
    ctx.fillStyle = "#e8e8e4";
    ctx.fillRect(40, 32, 720, 386);
    ctx.strokeRect(40, 32, 720, 386);
    ctx.fillStyle = "#000000";
    ctx.font = "11px monospace";
    ctx.fillText("BASEDMINING — SOLO MINING ODDS", 60, 64);
    ctx.fillStyle = "rgba(0,0,0,0.4)";
    ctx.fillText("CHANCE PER BLOCK", 60, 84);
    ctx.fillStyle = "rgba(0,0,0,0.4)";
    ctx.font = "24px sans-serif";
    ctx.fillText("1 in", 60, 172);
    ctx.fillStyle = "#000000";
    ctx.font = "bold 80px sans-serif";
    ctx.fillText(formatOdds(odds.soloOdds), 160, 180);
    ctx.strokeStyle = "rgba(0,0,0,0.15)";
    ctx.beginPath();
    ctx.moveTo(60, 210);
    ctx.lineTo(740, 210);
    ctx.stroke();
    const cols = [
      { label: "PER DAY", value: `1 in ${formatOdds(odds.oddsPerDay)}` },
      { label: "PER YEAR", value: `1 in ${formatOdds(odds.oddsPerYear)}` },
      { label: "HASHRATE", value: `${hashrate} ${unit}` },
    ];
    cols.forEach((col, i) => {
      const x = 60 + i * 240;
      ctx.fillStyle = "rgba(0,0,0,0.4)";
      ctx.font = "10px monospace";
      ctx.fillText(col.label, x, 240);
      ctx.fillStyle = "#000000";
      ctx.font = "bold 18px sans-serif";
      ctx.fillText(col.value, x, 270);
    });
    ctx.fillStyle = "#0000FF";
    ctx.font = "11px monospace";
    ctx.fillText("basedmining.xyz", 60, 390);
    ctx.fillStyle = "#000000";
    ctx.fillText("CALCULATE YOURS \u2192", 580, 390);
    const link = document.createElement("a");
    link.download = "basedmining-odds.png";
    link.href = canvas.toDataURL("image/png");
    link.click();
  }

  // Compute block reward directly from network height so it shows without needing to calculate
  const blockRewardDisplay = network
    ? `${50 / 2 ** Math.floor(network.height / 210_000)} BTC`
    : "\u2014";

  const diffAdj = calcDiffAdjust();
  const luck = poolLuck();
  const showWorkers = btcAddress.trim().length > 0;

  const monoStyle = "var(--font-mono, monospace)";
  const displayStyle = "var(--font-display, sans-serif)";

  const sectionTitleStyle: React.CSSProperties = {
    fontFamily: monoStyle,
    fontSize: "11px",
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: "3px",
    color: textColor,
    display: "block",
    marginBottom: "12px",
  };

  // Miner lookup status message for display
  const lookupStatus = minerLookup.state;
  const lookupMessage =
    lookupStatus.status === "not_found" || lookupStatus.status === "error"
      ? lookupStatus.message
      : null;
  const lookupFound = lookupStatus.status === "found" && minerStats !== null;

  // Determine active worker count for heatmap — prefer miner-specific stats
  const activeWorkerCount = lookupFound
    ? minerStats.workerCount
    : (pool?.worker_count ?? 0);

  return (
    <div data-ocid="calculator">
      {/* Input Card */}
      <div style={cardStyle()} data-ocid="input.card">
        <span style={sectionTitleStyle}>Input</span>

        <label
          htmlFor="btc-address"
          style={{ ...labelStyle(), marginBottom: "4px" }}
        >
          BTC Address
        </label>
        <input
          id="btc-address"
          data-ocid="btc_address.input"
          type="text"
          value={btcAddress}
          onChange={(e) => setBtcAddress(e.target.value)}
          placeholder="bc1q..."
          style={{
            width: "100%",
            border,
            background: isDark
              ? "rgba(255,255,255,0.03)"
              : "rgba(255,255,255,0.7)",
            color: textColor,
            fontFamily: monoStyle,
            fontSize: "12px",
            padding: "8px 10px",
            borderRadius: 0,
            outline: "none",
            boxSizing: "border-box",
            marginBottom: "12px",
          }}
        />

        <div
          style={{
            textAlign: "center",
            color: mutedColor,
            fontFamily: monoStyle,
            fontSize: "9px",
            letterSpacing: "3px",
            marginBottom: "12px",
          }}
        >
          — or —
        </div>

        <label
          htmlFor="hashrate-input"
          style={{ ...labelStyle(), marginBottom: "4px" }}
        >
          Hashrate
        </label>
        <div style={{ display: "flex", gap: "8px", marginBottom: "8px" }}>
          <input
            id="hashrate-input"
            data-ocid="hashrate.input"
            type="number"
            value={hashrate}
            min={0.001}
            step="any"
            onChange={(e) =>
              setHashrate(Number.parseFloat(e.target.value) || 0)
            }
            style={{
              flex: 1,
              border,
              background: isDark
                ? "rgba(255,255,255,0.03)"
                : "rgba(255,255,255,0.7)",
              color: textColor,
              fontFamily: monoStyle,
              fontSize: "14px",
              padding: "8px 10px",
              borderRadius: 0,
              outline: "none",
              minWidth: 0,
            }}
          />
          <div style={{ display: "flex" }}>
            {UNITS.map((u, idx) => (
              <button
                type="button"
                key={u}
                data-ocid={`unit.${u.replace("/", "").toLowerCase()}.toggle`}
                onClick={() => setUnit(u)}
                style={{
                  border,
                  borderLeft: idx === 0 ? border : "none",
                  background: unit === u ? "#0000FF" : "transparent",
                  color: unit === u ? "#ffffff" : mutedColor,
                  fontFamily: monoStyle,
                  fontSize: "8px",
                  letterSpacing: "1px",
                  textTransform: "uppercase",
                  cursor: "pointer",
                  padding: "4px 6px",
                  borderRadius: 0,
                  whiteSpace: "nowrap",
                }}
              >
                {u}
              </button>
            ))}
          </div>
        </div>

        {/* Log slider */}
        <div style={{ marginBottom: "4px" }}>
          <input
            data-ocid="hashrate.slider"
            type="range"
            min={LOG_MIN}
            max={LOG_MAX}
            step={0.01}
            value={sliderValue}
            onChange={(e) => onSliderChange(Number.parseFloat(e.target.value))}
            style={{ width: "100%", accentColor: "#0000FF" }}
          />
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              marginTop: "2px",
            }}
          >
            <span style={{ ...labelStyle(true), marginBottom: 0 }}>1 MH/s</span>
            <span style={{ ...labelStyle(false), marginBottom: 0 }}>
              {hashrate} {unit}
            </span>
            <span style={{ ...labelStyle(true), marginBottom: 0 }}>
              10 PH/s
            </span>
          </div>
        </div>

        <button
          type="button"
          data-ocid="calculate.primary_button"
          onClick={() => void handleCalculate()}
          disabled={isLoading}
          className="flat-button-primary"
          style={{ marginTop: "12px", opacity: isLoading ? 0.7 : 1 }}
        >
          {isLoading ? "FETCHING WALLET..." : "CALCULATE ODDS"}
        </button>

        {/* Lookup status feedback */}
        {lookupMessage && (
          <p
            data-ocid="miner_lookup.error_state"
            style={{
              fontFamily: monoStyle,
              fontSize: "9px",
              letterSpacing: "2px",
              textTransform: "uppercase",
              color: lookupStatus.status === "error" ? "#ff4444" : mutedColor,
              marginTop: "8px",
              marginBottom: 0,
            }}
          >
            {lookupMessage}
          </p>
        )}

        {lookupFound && (
          <p
            data-ocid="miner_lookup.success_state"
            style={{
              fontFamily: monoStyle,
              fontSize: "9px",
              letterSpacing: "2px",
              textTransform: "uppercase",
              color: "#22c55e",
              marginTop: "8px",
              marginBottom: 0,
            }}
          >
            ✓ Wallet found · {formatHashrate(minerStats.hashrate)} ·{" "}
            {minerStats.workerCount} worker
            {minerStats.workerCount !== 1 ? "s" : ""}
          </p>
        )}
      </div>

      {/* Main Odds Card — shown directly below input once calculated */}
      {hasCalculated && (
        <div style={cardStyle(true)} data-ocid="odds.card">
          <span style={{ ...labelStyle(), marginBottom: "2px" }}>
            YOUR SOLO ODDS
          </span>
          <span style={{ ...labelStyle(true), marginBottom: "12px" }}>
            CHANCE PER BLOCK
          </span>

          <div
            style={{
              height: "120px",
              display: "flex",
              alignItems: "center",
              overflow: "hidden",
              gap: "8px",
            }}
          >
            <span
              style={{
                fontFamily: displayStyle,
                fontSize: "32px",
                fontWeight: 700,
                color: mutedColor,
                flexShrink: 0,
              }}
            >
              1 in
            </span>
            <span
              ref={oddsNumberRef}
              style={{
                fontFamily: displayStyle,
                fontSize: `${oddsFontSize}px`,
                fontWeight: 700,
                color: textColor,
                transition: "font-size 0.2s ease",
                lineHeight: 1,
                whiteSpace: "nowrap",
                overflow: "hidden",
              }}
            >
              {odds ? formatOdds(odds.soloOdds) : "\u2014"}
            </span>
          </div>

          <div style={{ display: "flex", borderTop: border, marginTop: "4px" }}>
            <div style={{ flex: 1, paddingTop: "10px", paddingRight: "12px" }}>
              <span style={labelStyle(true)}>CHANCE PER DAY</span>
              <span
                style={{
                  fontFamily: displayStyle,
                  fontSize: "22px",
                  fontWeight: 700,
                  color: textColor,
                }}
              >
                1 in {odds ? formatOdds(odds.oddsPerDay) : "\u2014"}
              </span>
            </div>
            <div
              style={{
                flex: 1,
                paddingTop: "10px",
                paddingLeft: "12px",
                borderLeft: border,
              }}
            >
              <span style={labelStyle(true)}>TIME ESTIMATE</span>
              <span
                style={{
                  fontFamily: displayStyle,
                  fontSize: "22px",
                  fontWeight: 700,
                  color: textColor,
                }}
              >
                {odds ? formatExpectedTime(odds.soloExpectedDays) : "\u2014"}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Network + Pool Stats — always visible */}
      <LiveStatsCards
        network={network}
        pool={pool}
        price={price}
        blockReward={blockRewardDisplay}
        diffAdj={diffAdj}
        luck={luck}
        border={border}
        textColor={textColor}
        mutedColor={mutedColor}
        isDark={isDark}
      />

      {/* Results */}
      {hasCalculated && (
        <>
          {/* Jackpot Meter */}
          <div style={cardStyle()} data-ocid="jackpot.card">
            <span style={sectionTitleStyle}>JACKPOT METER</span>
            <div
              style={{
                position: "relative",
                height: "12px",
                background: isDark
                  ? "rgba(255,255,255,0.1)"
                  : "rgba(0,0,0,0.1)",
                border,
              }}
            >
              <div
                style={{
                  position: "absolute",
                  left: 0,
                  top: 0,
                  bottom: 0,
                  width: `${Math.min(100, (odds?.soloProbPerDay ?? 0) * 100)}%`,
                  background: "#0000FF",
                  minWidth: odds ? "4px" : "0",
                }}
              />
            </div>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                marginTop: "4px",
              }}
            >
              <span style={labelStyle(true)}>0 days</span>
              <span style={labelStyle(true)}>
                {odds ? formatExpectedTime(odds.soloExpectedDays) : "\u2014"}
              </span>
            </div>
            <p
              style={{
                fontFamily: monoStyle,
                fontSize: "10px",
                color: mutedColor,
                marginTop: "6px",
                marginBottom: 0,
              }}
            >
              Probability per day ={" "}
              {odds ? `${(odds.soloProbPerDay * 100).toFixed(7)}%` : "\u2014"}
            </p>
            <p
              style={{
                fontFamily: monoStyle,
                fontSize: "10px",
                color: textColor,
                marginTop: "4px",
                marginBottom: 0,
              }}
            >
              Next expected win:{" "}
              {odds ? formatExpectedTime(odds.soloExpectedDays) : "\u2014"}
            </p>
          </div>

          {/* Live Workers Heatmap */}
          {showWorkers && (
            <div style={cardStyle()} data-ocid="workers.card">
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: "10px",
                }}
              >
                <span style={sectionTitleStyle}>LIVE WORKERS</span>
                <div
                  style={{ display: "flex", alignItems: "center", gap: "5px" }}
                >
                  <span
                    className="pulsing-dot"
                    style={{
                      width: "6px",
                      height: "6px",
                      borderRadius: "50%",
                      backgroundColor: "#22c55e",
                      display: "inline-block",
                    }}
                  />
                  <span
                    style={{
                      fontFamily: monoStyle,
                      fontSize: "9px",
                      letterSpacing: "3px",
                      color: "#22c55e",
                    }}
                  >
                    LIVE
                  </span>
                </div>
              </div>

              {/* Miner-specific stats when address resolved */}
              {lookupFound ? (
                <>
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "1fr 1fr",
                      gap: "0",
                      borderTop: border,
                      borderLeft: border,
                      marginBottom: "12px",
                    }}
                  >
                    {[
                      {
                        label: "YOUR HASHRATE",
                        value: formatHashrate(minerStats.hashrate),
                      },
                      {
                        label: "WORKERS",
                        value: String(minerStats.workerCount),
                      },
                      ...(minerStats.acceptedShares > 0
                        ? [
                            {
                              label: "ACCEPTED SHARES",
                              value: minerStats.acceptedShares.toLocaleString(),
                            },
                          ]
                        : []),
                      ...(minerStats.rejectedShares > 0
                        ? [
                            {
                              label: "REJECTED SHARES",
                              value: minerStats.rejectedShares.toLocaleString(),
                            },
                          ]
                        : []),
                      ...(minerStats.pendingBalance !== null
                        ? [
                            {
                              label: "PENDING BALANCE",
                              value: `${minerStats.pendingBalance.toFixed(8)} BTC`,
                            },
                          ]
                        : []),
                    ].map(({ label, value }) => (
                      <div
                        key={label}
                        style={{
                          borderRight: border,
                          borderBottom: border,
                          padding: "8px",
                        }}
                      >
                        <span
                          style={{
                            fontFamily: monoStyle,
                            fontSize: "8px",
                            letterSpacing: "2px",
                            textTransform: "uppercase" as const,
                            color: mutedColor,
                            display: "block",
                          }}
                        >
                          {label}
                        </span>
                        <span
                          style={{
                            fontFamily: monoStyle,
                            fontSize: "11px",
                            fontWeight: 700,
                            color: textColor,
                            display: "block",
                          }}
                        >
                          {value}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Per-worker breakdown if available */}
                  {minerStats.workers.length > 0 && (
                    <div style={{ marginBottom: "12px" }}>
                      <span
                        style={{
                          ...labelStyle(true),
                          marginBottom: "6px",
                        }}
                      >
                        WORKER BREAKDOWN
                      </span>
                      {minerStats.workers.slice(0, 8).map((w, i) => (
                        <div
                          key={`worker-${w.name}-${i}`}
                          data-ocid={`worker.item.${i + 1}`}
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            borderTop: i === 0 ? border : "none",
                            borderBottom: border,
                            borderLeft: border,
                            borderRight: border,
                            padding: "5px 8px",
                          }}
                        >
                          <span
                            style={{
                              fontFamily: monoStyle,
                              fontSize: "10px",
                              color: textColor,
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                              maxWidth: "55%",
                            }}
                          >
                            {w.name}
                          </span>
                          <span
                            style={{
                              fontFamily: monoStyle,
                              fontSize: "10px",
                              color: mutedColor,
                            }}
                          >
                            {formatHashrate(w.hashrate)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <p
                  data-ocid="workers.loading_state"
                  style={{
                    fontFamily: monoStyle,
                    fontSize: "10px",
                    color: mutedColor,
                    marginTop: 0,
                    marginBottom: "10px",
                  }}
                >
                  {isLoading
                    ? "Fetching wallet stats..."
                    : pool
                      ? `${pool.worker_count} workers currently hashing (${pool.user_count} miners)`
                      : "Loading..."}
                </p>
              )}

              <WorkersHeatmap workerCount={activeWorkerCount} isDark={isDark} />
            </div>
          )}

          {/* Win Simulator */}
          <div style={cardStyle()} data-ocid="simulator.card">
            <span style={sectionTitleStyle}>WIN SIMULATOR</span>
            <button
              type="button"
              data-ocid="simulate.primary_button"
              onClick={runSimulation}
              disabled={simRunning}
              style={{
                width: "100%",
                border: "1px solid #0000FF",
                background: "transparent",
                color: "#0000FF",
                fontFamily: monoStyle,
                fontSize: "10px",
                letterSpacing: "3px",
                textTransform: "uppercase",
                cursor: simRunning ? "wait" : "pointer",
                padding: "12px",
                borderRadius: 0,
                opacity: simRunning ? 0.6 : 1,
              }}
            >
              {simRunning ? "\u25b7 SIMULATING..." : "\u25b7 SIMULATE 30 DAYS"}
            </button>

            {simResult && !simRunning && (
              <div style={{ marginTop: "16px" }}>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr 1fr",
                    gap: "0",
                    borderTop: border,
                    borderLeft: border,
                  }}
                >
                  {[
                    {
                      label: "BLOCKS FOUND",
                      value: String(simResult.blocksFound),
                    },
                    {
                      label: "TOTAL EARNINGS",
                      value: formatBtcUsd(simResult.totalBtc),
                    },
                    {
                      label: "BEST STREAK",
                      value: `${simResult.bestStreak} blks`,
                    },
                  ].map(({ label, value }) => (
                    <div
                      key={label}
                      style={{
                        borderRight: border,
                        borderBottom: border,
                        padding: "8px",
                      }}
                    >
                      <span style={labelStyle(true)}>{label}</span>
                      <span
                        style={{
                          fontFamily: displayStyle,
                          fontSize: "14px",
                          fontWeight: 700,
                          color: textColor,
                          display: "block",
                          wordBreak: "break-word",
                        }}
                      >
                        {value}
                      </span>
                    </div>
                  ))}
                </div>
                <div
                  style={{
                    borderLeft: border,
                    borderRight: border,
                    borderBottom: border,
                    padding: "8px",
                  }}
                >
                  <span style={labelStyle(true)}>WORST STREAK</span>
                  <span
                    style={{
                      fontFamily: displayStyle,
                      fontSize: "14px",
                      fontWeight: 700,
                      color: textColor,
                      display: "block",
                    }}
                  >
                    {simResult.worstStreak} blocks without a win
                  </span>
                </div>
                <SimBarChart
                  dailyEarnings={simResult.dailyEarnings}
                  isDark={isDark}
                  border={border}
                />
              </div>
            )}
          </div>

          {/* Share Card */}
          <div style={cardStyle()} data-ocid="share.card">
            <span style={sectionTitleStyle}>SHARE YOUR ODDS</span>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(5, 1fr)",
                gap: "0",
                border,
              }}
            >
              {(
                [
                  {
                    label: "X",
                    icon: "\u{1D54F}",
                    id: "x",
                    action: () => {
                      window.open(
                        `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText())}`,
                      );
                    },
                  },
                  {
                    label: "FARCASTER",
                    icon: "\u29c1",
                    id: "farcaster",
                    action: () => {
                      window.open(
                        `https://warpcast.com/~/compose?text=${encodeURIComponent(shareText())}`,
                      );
                    },
                  },
                  {
                    label: "WHATSAPP",
                    icon: "\u2706",
                    id: "whatsapp",
                    action: () => {
                      window.open(
                        `https://api.whatsapp.com/send?text=${encodeURIComponent(shareText())}`,
                      );
                    },
                  },
                  {
                    label: "DOWNLOAD",
                    icon: "\u2193",
                    id: "download",
                    action: downloadImage,
                  },
                  {
                    label: copied ? "COPIED!" : "COPY",
                    icon: "\u29c9",
                    id: "copy",
                    action: copyLink,
                  },
                ] as {
                  label: string;
                  icon: string;
                  id: string;
                  action: () => void;
                }[]
              ).map(({ label, icon, id, action }, i) => (
                <button
                  type="button"
                  key={id}
                  data-ocid={`share.${id}.button`}
                  onClick={action}
                  style={{
                    border: "none",
                    borderLeft: i > 0 ? border : "none",
                    background: "transparent",
                    color: textColor,
                    padding: "12px 4px",
                    cursor: "pointer",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: "6px",
                    fontFamily: monoStyle,
                    borderRadius: 0,
                  }}
                >
                  <span style={{ fontSize: "18px", lineHeight: 1 }}>
                    {icon}
                  </span>
                  <span
                    style={{
                      fontSize: "7px",
                      letterSpacing: "1px",
                      textTransform: "uppercase",
                      color: mutedColor,
                    }}
                  >
                    {label}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function StatCell({
  label,
  value,
  border,
  textColor,
  mutedColor,
}: {
  label: string;
  value: string;
  border: string;
  textColor: string;
  mutedColor: string;
}) {
  return (
    <div style={{ borderTop: border, padding: "6px 0" }}>
      <span
        style={{
          fontFamily: "var(--font-mono, monospace)",
          fontSize: "8px",
          letterSpacing: "2px",
          textTransform: "uppercase" as const,
          color: mutedColor,
          display: "block",
        }}
      >
        {label}
      </span>
      <span
        style={{
          fontFamily: "var(--font-mono, monospace)",
          fontSize: "11px",
          fontWeight: 700,
          color: textColor,
          display: "block",
          wordBreak: "break-all",
        }}
      >
        {value}
      </span>
    </div>
  );
}

function LiveStatsCards({
  network,
  pool,
  price,
  blockReward,
  diffAdj,
  luck,
  border,
  textColor,
  mutedColor,
  isDark,
}: {
  network: import("../types").NetworkStatus | null;
  pool: import("../types").PoolStatus | null;
  price: import("../types").BtcPrice | null;
  blockReward: string;
  diffAdj: { pct: number; remaining: number } | null;
  luck: number | null;
  border: string;
  textColor: string;
  mutedColor: string;
  isDark: boolean;
}) {
  const monoStyle = "var(--font-mono, monospace)";
  const bg = isDark ? "rgba(255,255,255,0.05)" : "rgba(232,232,228,0.6)";
  const cardBase: React.CSSProperties = {
    border,
    background: bg,
    borderRadius: 0,
    padding: "16px",
    marginBottom: 0,
  };
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "1fr 1fr",
        gap: "12px",
        marginBottom: "12px",
      }}
    >
      {/* Network card */}
      <div style={cardBase} data-ocid="network.card">
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "5px",
            marginBottom: "10px",
          }}
        >
          <span
            className="pulsing-dot"
            style={{
              width: "6px",
              height: "6px",
              borderRadius: "50%",
              backgroundColor: "#22c55e",
              display: "inline-block",
            }}
          />
          <span
            style={{
              fontFamily: monoStyle,
              fontSize: "9px",
              letterSpacing: "3px",
              textTransform: "uppercase",
              fontWeight: 700,
              color: textColor,
            }}
          >
            NETWORK
          </span>
        </div>
        <StatCell
          label="HASHRATE"
          value={network ? formatHashrate(network.network_hashrate) : "\u2014"}
          border={border}
          textColor={textColor}
          mutedColor={mutedColor}
        />
        <StatCell
          label="DIFFICULTY"
          value={network ? formatLarge(network.network_difficulty) : "\u2014"}
          border={border}
          textColor={textColor}
          mutedColor={mutedColor}
        />
        <StatCell
          label="HEIGHT"
          value={network ? network.height.toLocaleString() : "\u2014"}
          border={border}
          textColor={textColor}
          mutedColor={mutedColor}
        />
        <StatCell
          label="BLOCK REWARD"
          value={blockReward}
          border={border}
          textColor={textColor}
          mutedColor={mutedColor}
        />
        <StatCell
          label="BTC PRICE"
          value={price ? `$${price.USD.toLocaleString()}` : "\u2014"}
          border={border}
          textColor={textColor}
          mutedColor={mutedColor}
        />
        <StatCell
          label="DIFF ADJ"
          value={
            diffAdj ? `${diffAdj.pct}% (${diffAdj.remaining} blks)` : "\u2014"
          }
          border={border}
          textColor={textColor}
          mutedColor={mutedColor}
        />
      </div>

      {/* Pool card */}
      <div style={cardBase} data-ocid="pool.card">
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "5px",
            marginBottom: "10px",
          }}
        >
          <span
            className="pulsing-dot"
            style={{
              width: "6px",
              height: "6px",
              borderRadius: "50%",
              backgroundColor: "#0000FF",
              display: "inline-block",
            }}
          />
          <span
            style={{
              fontFamily: monoStyle,
              fontSize: "9px",
              letterSpacing: "3px",
              textTransform: "uppercase",
              fontWeight: 700,
              color: textColor,
            }}
          >
            BASED POOL
          </span>
        </div>
        <StatCell
          label="POOL HASHRATE"
          value={pool ? formatHashrate(pool.hashrate_1m) : "\u2014"}
          border={border}
          textColor={textColor}
          mutedColor={mutedColor}
        />
        <StatCell
          label="ACTIVE MINERS"
          value={pool ? String(pool.user_count) : "\u2014"}
          border={border}
          textColor={textColor}
          mutedColor={mutedColor}
        />
        <StatCell
          label="POOL LUCK"
          value={luck !== null ? `${luck}%` : "\u2014"}
          border={border}
          textColor={textColor}
          mutedColor={mutedColor}
        />
        <StatCell
          label="BLOCKS FOUND"
          value={pool ? String(pool.block_count) : "\u2014"}
          border={border}
          textColor={textColor}
          mutedColor={mutedColor}
        />
        <StatCell
          label="WORKERS"
          value={pool ? String(pool.worker_count) : "\u2014"}
          border={border}
          textColor={textColor}
          mutedColor={mutedColor}
        />
        <StatCell
          label="UPTIME"
          value={pool ? formatUptime(pool.uptime_secs) : "\u2014"}
          border={border}
          textColor={textColor}
          mutedColor={mutedColor}
        />
      </div>
    </div>
  );
}

function WorkersHeatmap({
  workerCount,
  isDark,
}: { workerCount: number; isDark: boolean }) {
  const COLS = 20;
  const ROWS = 4;
  const TOTAL = COLS * ROWS;

  return (
    <div style={{ overflowX: "auto" }}>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: `repeat(${COLS}, 16px)`,
          gap: "3px",
          minWidth: `${COLS * 16 + (COLS - 1) * 3}px`,
        }}
      >
        {Array.from({ length: TOTAL }, (_, i) => {
          const isActive = i < workerCount;
          const opacity = isActive
            ? 0.3 + (i / Math.max(workerCount, 1)) * 0.7
            : 1;
          const bg = isActive
            ? `rgba(0,0,255,${opacity})`
            : isDark
              ? "rgba(255,255,255,0.05)"
              : "rgba(0,0,0,0.06)";
          return (
            <div
              key={`worker-cell-${i}-of-${TOTAL}`}
              style={{ width: "16px", height: "16px", background: bg }}
            />
          );
        })}
      </div>
    </div>
  );
}

function SimBarChart({
  dailyEarnings,
  isDark,
  border,
}: { dailyEarnings: number[]; isDark: boolean; border: string }) {
  const max = Math.max(...dailyEarnings, 0.000001);
  return (
    <div style={{ marginTop: "12px" }}>
      <div
        style={{
          display: "flex",
          alignItems: "flex-end",
          gap: "2px",
          height: "60px",
          borderBottom: border,
        }}
      >
        {dailyEarnings.map((v, i) => (
          <div
            key={`day-${i + 1}`}
            style={{
              flex: 1,
              height: `${Math.max(4, (v / max) * 60)}px`,
              background:
                v > 0
                  ? "#0000FF"
                  : isDark
                    ? "rgba(255,255,255,0.06)"
                    : "rgba(0,0,0,0.06)",
              minWidth: 0,
            }}
          />
        ))}
      </div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          marginTop: "4px",
        }}
      >
        <span
          style={{
            fontFamily: "var(--font-mono, monospace)",
            fontSize: "8px",
            letterSpacing: "2px",
            opacity: 0.4,
          }}
        >
          Day 1
        </span>
        <span
          style={{
            fontFamily: "var(--font-mono, monospace)",
            fontSize: "8px",
            letterSpacing: "2px",
            opacity: 0.4,
          }}
        >
          Day 30
        </span>
      </div>
    </div>
  );
}

function formatLarge(n: number): string {
  if (n >= 1e18) return `${(n / 1e18).toFixed(2)}E`;
  if (n >= 1e15) return `${(n / 1e15).toFixed(2)}P`;
  if (n >= 1e12) return `${(n / 1e12).toFixed(2)}T`;
  if (n >= 1e9) return `${(n / 1e9).toFixed(2)}G`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
  return n.toLocaleString();
}

function formatUptime(secs: number): string {
  const d = Math.floor(secs / 86400);
  const h = Math.floor((secs % 86400) / 3600);
  if (d > 0) return `${d}d ${h}h`;
  return `${h}h ${Math.floor((secs % 3600) / 60)}m`;
}

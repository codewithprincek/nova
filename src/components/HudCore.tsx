type HudCoreProps = {
  listening: boolean;
  speaking: boolean;
  thinking: boolean;
  booted: boolean;
};

export function HudCore({ listening, speaking, thinking, booted }: HudCoreProps) {
  const ticks = Array.from({ length: 72 }, (_, i) => i);
  const state = listening ? "LISTENING" : speaking ? "SPEAKING" : thinking ? "THINKING" : "STANDBY";

  return (
    <div
      className={[
        "hud-core",
        booted ? "booted" : "",
        listening ? "is-listening" : "",
        speaking ? "is-speaking" : "",
        thinking ? "is-thinking" : "",
      ].join(" ")}
    >
      <svg className="hud-svg" viewBox="0 0 480 480" aria-hidden="true">
        <defs>
          <radialGradient id="coreGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#7af0ff" stopOpacity="0.9" />
            <stop offset="45%" stopColor="#1aa7c8" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#041018" stopOpacity="0" />
          </radialGradient>
        </defs>

        <circle cx="240" cy="240" r="210" fill="none" stroke="rgba(92,225,255,0.12)" strokeWidth="1" />
        <g className="spin spin-slow">
          <circle
            cx="240"
            cy="240"
            r="188"
            fill="none"
            stroke="rgba(92,225,255,0.45)"
            strokeWidth="2"
            strokeDasharray="18 10 4 14"
          />
        </g>
        <g className="spin spin-mid reverse">
          {ticks.map((i) => {
            const a = (i / 72) * Math.PI * 2;
            const inner = i % 6 === 0 ? 168 : 176;
            const outer = 184;
            return (
              <line
                key={i}
                x1={240 + Math.cos(a) * inner}
                y1={240 + Math.sin(a) * inner}
                x2={240 + Math.cos(a) * outer}
                y2={240 + Math.sin(a) * outer}
                stroke={i % 6 === 0 ? "rgba(240,193,75,0.85)" : "rgba(92,225,255,0.55)"}
                strokeWidth={i % 6 === 0 ? 2 : 1}
              />
            );
          })}
        </g>
        <g className="spin spin-fast">
          <circle
            cx="240"
            cy="240"
            r="146"
            fill="none"
            stroke="rgba(92,225,255,0.7)"
            strokeWidth="1.5"
            strokeDasharray="60 220"
            strokeLinecap="round"
          />
          <circle
            cx="240"
            cy="240"
            r="132"
            fill="none"
            stroke="rgba(240,193,75,0.55)"
            strokeWidth="1"
            strokeDasharray="40 180"
            transform="rotate(90 240 240)"
          />
        </g>
        <circle cx="240" cy="240" r="96" fill="none" stroke="rgba(92,225,255,0.35)" strokeWidth="1" />
        <circle cx="240" cy="240" r="78" fill="url(#coreGlow)" />
        <circle cx="240" cy="240" r="34" fill="none" stroke="#5ce1ff" strokeWidth="2" />
        <circle cx="240" cy="240" r="12" className="core-dot" />
      </svg>
      <div className="hud-label">
        <div className="hud-name">NOVA</div>
        <div className="hud-state">{state}</div>
      </div>
    </div>
  );
}

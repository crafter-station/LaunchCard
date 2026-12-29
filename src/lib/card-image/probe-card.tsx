export function ProbeCard() {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: 48,
        backgroundColor: "#000",
        backgroundImage:
          "radial-gradient(circle at 85% 0%, rgba(255, 193, 7, 0.28), transparent 55%)",
        border: "1px solid #2e2e2e",
        color: "#ededed",
      }}
    >
      <span style={{ fontSize: 24, color: "#a1a1a1" }}>
        Mañana en Product Hunt
      </span>
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <span style={{ fontSize: 72, fontWeight: 600 }}>Distilled</span>
        <span style={{ fontSize: 24, color: "#a1a1a1" }}>
          by Crafter Station
        </span>
      </div>
    </div>
  );
}

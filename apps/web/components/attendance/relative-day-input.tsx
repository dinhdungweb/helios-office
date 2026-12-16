import styles from "./attendance-machines.module.css";

export function RelativeDayInput({
  before,
  value,
  onChange,
}: {
  before: boolean;
  value?: string | string[];
  onChange: (days: string) => void;
}) {
  const label = before ? "TRƯỚC NGÀY HIỆN TẠI" : "SAU NGÀY HIỆN TẠI";
  return (
    <div className={styles.relativeDate}>
      <label style={{ gridColumn: "span 2" }}>
        <input disabled aria-label="Mốc so sánh" value={label} />
      </label>
      <label>
        <input
          type="number"
          aria-label={
            before ? "Số ngày trước hiện tại" : "Số ngày sau hiện tại"
          }
          min="0"
          max="99999"
          value={typeof value === "string" ? value : "0"}
          onChange={(e) => onChange(e.target.value)}
          onBlur={() => {
            if (!value) onChange("0");
          }}
        />
        <span>ngày</span>
      </label>
    </div>
  );
}

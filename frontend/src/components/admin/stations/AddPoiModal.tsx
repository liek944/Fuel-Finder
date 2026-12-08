import React from "react";

interface AddPoiModalProps {
  formType: string;
  setFormType: (v: string) => void;
  formName: string;
  setFormName: (v: string) => void;
  formBrand: string;
  setFormBrand: (v: string) => void;
  formPrice: string;
  setFormPrice: (v: string) => void;
  formFuelPrices: Array<{ fuel_type: string; price: string }>;
  setFormFuelPrices: (v: Array<{ fuel_type: string; price: string }>) => void;
  formAddress: string;
  setFormAddress: (v: string) => void;
  formPhone: string;
  setFormPhone: (v: string) => void;
  formServices: string[];
  setFormServices: (v: string[]) => void;
  formOpenTime: string;
  setFormOpenTime: (v: string) => void;
  formCloseTime: string;
  setFormCloseTime: (v: string) => void;
  unknownTime: boolean;
  setUnknownTime: (v: boolean) => void;
  formPrevOpenRef: React.MutableRefObject<string>;
  formPrevCloseRef: React.MutableRefObject<string>;
  imagePreviewUrls: string[];
  onImageSelect: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onRemoveImage: (idx: number) => void;
  formMsg: { type: "error" | "success"; text: string } | null;
  formSubmitting: boolean;
  canSubmit: boolean;
  onSubmit: () => void;
  onCancel: () => void;
}

const POI_TYPES = [
  { type: "gas", icon: "⛽", label: "Gas Station", color: "#2196F3" },
  { type: "convenience", icon: "🏪", label: "Store", color: "#FF9800" },
  { type: "repair", icon: "🔧", label: "Repair", color: "#9C27B0" },
  { type: "car_wash", icon: "🚗", label: "Car Wash", color: "#00BCD4" },
  { type: "motor_shop", icon: "🏍️", label: "Motor Shop", color: "#F44336" },
];

const AddPoiModal: React.FC<AddPoiModalProps> = ({
  formType,
  setFormType,
  formName,
  setFormName,
  formBrand,
  setFormBrand,
  formPrice,
  setFormPrice,
  formFuelPrices,
  setFormFuelPrices,
  formAddress,
  setFormAddress,
  formPhone,
  setFormPhone,
  formServices,
  setFormServices,
  formOpenTime,
  setFormOpenTime,
  formCloseTime,
  setFormCloseTime,
  unknownTime,
  setUnknownTime,
  formPrevOpenRef,
  formPrevCloseRef,
  imagePreviewUrls,
  onImageSelect,
  onRemoveImage,
  formMsg,
  formSubmitting,
  canSubmit,
  onSubmit,
  onCancel,
}) => {
  const is24Hours = formOpenTime === "00:00" && formCloseTime === "23:59";
  const timeDisabled = unknownTime || is24Hours;

  return (
    <div className="poi-form-overlay">
      <div className="poi-form-container">
        <h3 style={{ margin: "0 0 20px 0", color: "#333", display: "flex", alignItems: "center", gap: 8 }}>
          📍 Add New POI
        </h3>

        <div style={{ marginBottom: 20 }}>
          <label style={{ display: "block", marginBottom: 10, fontWeight: 600, color: "#555", fontSize: "14px" }}>
            POI Type *
          </label>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10 }}>
            {POI_TYPES.map((poiType) => (
              <button
                key={poiType.type}
                onClick={() => {
                  setFormType(poiType.type);
                  if (poiType.type !== "gas") {
                    setFormBrand("");
                    setFormPrice("");
                  } else {
                    setFormBrand("Local");
                    setFormPrice("60.00");
                  }
                }}
                style={{
                  padding: "15px 10px",
                  background: formType === poiType.type ? poiType.color : "#f5f5f5",
                  color: formType === poiType.type ? "white" : "#666",
                  border: formType === poiType.type ? `2px solid ${poiType.color}` : "2px solid #ddd",
                  borderRadius: 8,
                  cursor: "pointer",
                  fontSize: "12px",
                  fontWeight: 600,
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: 6,
                  transition: "all 0.2s",
                }}
              >
                <span style={{ fontSize: "24px" }}>{poiType.icon}</span>
                <span>{poiType.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div style={{ marginBottom: 15 }}>
          <label style={{ display: "block", marginBottom: 6, fontWeight: 600, color: "#555", fontSize: "14px" }}>
            Name *
          </label>
          <input
            type="text"
            placeholder={formType === "gas" ? "Station name" : "POI name"}
            value={formName}
            onChange={(e) => setFormName(e.target.value)}
            style={{ width: "100%", padding: 10, border: "1px solid #ddd", borderRadius: 6, fontSize: 14 }}
          />
        </div>

        {formType === "gas" && (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 10 }}>
            <div>
              <label style={{ display: "block", marginBottom: 6, fontWeight: 600, color: "#555", fontSize: 12 }}>Brand</label>
              <input
                type="text"
                value={formBrand}
                onChange={(e) => setFormBrand(e.target.value)}
                style={{ width: "100%", padding: 8, border: "1px solid #ddd", borderRadius: 4, fontSize: 12 }}
              />
            </div>
            <div>
              <label style={{ display: "block", marginBottom: 6, fontWeight: 600, color: "#555", fontSize: 12 }}>Legacy Fuel Price</label>
              <input
                type="number"
                step="0.01"
                value={formPrice}
                onChange={(e) => setFormPrice(e.target.value)}
                style={{ width: "100%", padding: 8, border: "1px solid #ddd", borderRadius: 4, fontSize: 12 }}
              />
            </div>
          </div>
        )}

        {formType === "gas" && (
          <div style={{ marginBottom: 10 }}>
            <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Fuel Prices</div>
            {formFuelPrices.map((fp, idx) => (
              <div key={idx} style={{ display: "grid", gridTemplateColumns: "1fr 1fr 60px", gap: 6, marginBottom: 6 }}>
                <input
                  type="text"
                  placeholder="Fuel Type"
                  value={fp.fuel_type}
                  onChange={(e) => {
                    const arr = [...formFuelPrices];
                    arr[idx] = { ...arr[idx], fuel_type: e.target.value };
                    setFormFuelPrices(arr);
                  }}
                  style={{ padding: 8, border: "1px solid #ddd", borderRadius: 4, fontSize: 12 }}
                />
                <input
                  type="number"
                  step="0.01"
                  placeholder="0.00"
                  value={fp.price}
                  onChange={(e) => {
                    const arr = [...formFuelPrices];
                    arr[idx] = { ...arr[idx], price: e.target.value };
                    setFormFuelPrices(arr);
                  }}
                  style={{ padding: 8, border: "1px solid #ddd", borderRadius: 4, fontSize: 12 }}
                />
                <button
                  onClick={() => setFormFuelPrices(formFuelPrices.filter((_, i) => i !== idx))}
                  style={{ background: "#f44336", color: "white", border: "none", borderRadius: 4, cursor: "pointer", fontSize: 12 }}
                >
                  ✖
                </button>
              </div>
            ))}
            <button
              onClick={() => setFormFuelPrices([...formFuelPrices, { fuel_type: "", price: "" }])}
              style={{ background: "#2196F3", color: "white", border: "none", borderRadius: 4, cursor: "pointer", fontSize: 12, padding: "6px 10px", marginRight: 8 }}
            >
              ➕ Add fuel type
            </button>
            <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 11, marginTop: 8 }}>
              <input
                type="checkbox"
                checked={
                  formFuelPrices.length > 0 &&
                  formFuelPrices.every((p) => {
                    const v = Number(p.price);
                    return !Number.isFinite(v) || v <= 0;
                  })
                }
                onChange={(e) => {
                  if (!e.target.checked) return;
                  setFormFuelPrices(formFuelPrices.map((p) => ({ ...p, price: "0" })));
                }}
              />
              Set all fuel prices to Unknown (0.00)
            </label>
          </div>
        )}

        <div style={{ marginBottom: 10 }}>
          <label style={{ display: "block", marginBottom: 6, fontWeight: 600, color: "#555", fontSize: 12 }}>Address</label>
          <input type="text" value={formAddress} onChange={(e) => setFormAddress(e.target.value)} style={{ width: "100%", padding: 8, border: "1px solid #ddd", borderRadius: 4, fontSize: 12 }} />
        </div>
        <div style={{ marginBottom: 10 }}>
          <label style={{ display: "block", marginBottom: 6, fontWeight: 600, color: "#555", fontSize: 12 }}>Phone</label>
          <input type="text" value={formPhone} onChange={(e) => setFormPhone(e.target.value)} style={{ width: "100%", padding: 8, border: "1px solid #ddd", borderRadius: 4, fontSize: 12 }} />
        </div>

        {formType === "gas" && (
          <div style={{ marginBottom: 10 }}>
            <label style={{ display: "block", marginBottom: 6, fontWeight: 600, color: "#555", fontSize: 12 }}>Services (comma-separated)</label>
            <input
              type="text"
              value={formServices.join(", ")}
              onChange={(e) =>
                setFormServices(
                  e.target.value
                    .split(",")
                    .map((s) => s.trim())
                    .filter((s) => s.length > 0),
                )
              }
              style={{ width: "100%", padding: 8, border: "1px solid #ddd", borderRadius: 4, fontSize: 12 }}
              placeholder="e.g., Air, Car Wash, Restroom"
            />
          </div>
        )}

        <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Operating Hours</div>
        <div style={{ display: "flex", gap: 6, marginBottom: 6 }}>
          <input
            type="time"
            step="60"
            value={formOpenTime}
            onChange={(e) => setFormOpenTime(e.target.value)}
            disabled={timeDisabled}
            style={{ flex: 1, padding: 6, fontSize: 12, backgroundColor: timeDisabled ? "#f5f5f5" : undefined }}
          />
          <input
            type="time"
            step="60"
            value={formCloseTime}
            onChange={(e) => setFormCloseTime(e.target.value)}
            disabled={timeDisabled}
            style={{ flex: 1, padding: 6, fontSize: 12, backgroundColor: timeDisabled ? "#f5f5f5" : undefined }}
          />
        </div>
        <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, marginBottom: 4 }}>
          <input
            type="checkbox"
            checked={!unknownTime && is24Hours}
            onChange={(e) => {
              if (e.target.checked) {
                formPrevOpenRef.current = formOpenTime || "08:00";
                formPrevCloseRef.current = formCloseTime || "20:00";
                setFormOpenTime("00:00");
                setFormCloseTime("23:59");
                setUnknownTime(false);
              } else {
                setFormOpenTime(formPrevOpenRef.current || "08:00");
                setFormCloseTime(formPrevCloseRef.current || "20:00");
              }
            }}
            disabled={unknownTime}
          />
          Open 24 hours
        </label>
        <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, marginBottom: 12 }}>
          <input
            type="checkbox"
            checked={unknownTime}
            onChange={(e) => {
              const checked = e.target.checked;
              if (checked) {
                formPrevOpenRef.current = formOpenTime || "08:00";
                formPrevCloseRef.current = formCloseTime || "20:00";
              }
              setUnknownTime(checked);
              if (!checked) {
                setFormOpenTime(formPrevOpenRef.current || "08:00");
                setFormCloseTime(formPrevCloseRef.current || "20:00");
              }
            }}
          />
          Unknown time
        </label>

        <div style={{ marginBottom: 12 }}>
          <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Images (optional)</div>
          <input type="file" accept="image/*" multiple onChange={onImageSelect} style={{ fontSize: 12, width: "100%" }} />
          {imagePreviewUrls.length > 0 && (
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
              {imagePreviewUrls.map((url, idx) => (
                <div key={idx} style={{ position: "relative" }}>
                  <img src={url} alt={`Preview ${idx + 1}`} style={{ width: 60, height: 60, objectFit: "cover", borderRadius: 6, border: "1px solid #ddd" }} />
                  <button onClick={() => onRemoveImage(idx)} style={{ position: "absolute", top: -6, right: -6, background: "#f44336", color: "white", border: "none", borderRadius: "50%", width: 18, height: 18, cursor: "pointer", fontSize: 10 }}>✖</button>
                </div>
              ))}
            </div>
          )}
        </div>

        {formMsg && (
          <div style={{ marginBottom: 10, color: formMsg.type === "success" ? "#2e7d32" : "#d32f2f", fontSize: 12, fontWeight: 600 }}>
            {formMsg.text}
          </div>
        )}

        <div style={{ display: "flex", gap: 8 }}>
          <button
            onClick={onSubmit}
            disabled={formSubmitting || !canSubmit}
            style={{ flex: 1, padding: "10px 12px", background: formSubmitting ? "#ccc" : "#4CAF50", color: "white", border: "none", borderRadius: 6, cursor: formSubmitting ? "not-allowed" : "pointer", fontWeight: 700 }}
          >
            {formSubmitting ? "⏳ Saving..." : "💾 Save"}
          </button>
          <button
            onClick={onCancel}
            style={{ flex: 1, padding: "10px 12px", background: "#999", color: "white", border: "none", borderRadius: 6, cursor: "pointer", fontWeight: 700 }}
          >
            ✖️ Cancel
          </button>
        </div>
      </div>
    </div>
  );
};

export default AddPoiModal;

import React, { useState } from 'react';
import { ownerApi } from '../api/ownerApi';
import type { Station } from './OwnerDashboard';

interface EditStationModalProps {
  station: Station;
  onClose: () => void;
  onSave: (data: Partial<Station>) => void;
  isSaving?: boolean;
}

const PRESET_FUEL_TYPES = ['Diesel', 'Premium', 'Regular', 'Unleaded', 'Super Premium'];

const EditStationModal: React.FC<EditStationModalProps> = ({ station, onClose, onSave, isSaving = false }) => {
  const [formData, setFormData] = useState({
    name: station.name,
    brand: station.brand || '',
    address: station.address,
    phone: station.phone || '',
    operating_hours: station.operating_hours || { open: '', close: '' },
    services: station.services || [],
  });

  const [fuelPrices, setFuelPrices] = useState<{ fuel_type: string; price: string }[]>([]);
  const [newFuelType, setNewFuelType] = useState('');
  const [showCustomInput, setShowCustomInput] = useState(false);

  // Initialize fuel prices from existing data or presets
  React.useEffect(() => {
    if (station.fuel_prices && station.fuel_prices.length > 0) {
      setFuelPrices(
        station.fuel_prices.map((fp) => ({
          fuel_type: fp.fuel_type,
          price: String(fp.price),
        }))
      );
    } else {
      setFuelPrices([
        { fuel_type: 'Diesel', price: '' },
        { fuel_type: 'Premium', price: '' },
        { fuel_type: 'Regular', price: '' },
      ]);
    }
  }, [station.fuel_prices]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const validFuelPrices = fuelPrices
      .filter((fp) => fp.price && parseFloat(fp.price) > 0)
      .map((fp) => ({
        fuel_type: fp.fuel_type,
        price: parseFloat(fp.price),
      }));

    // Build update data, only including fields with valid values
    // The backend schema requires name and address to have min 1 character if provided
    const updateData: any = {};

    if (formData.name && formData.name.trim()) {
      updateData.name = formData.name.trim();
    }
    if (formData.address && formData.address.trim()) {
      updateData.address = formData.address.trim();
    }

    updateData.brand = formData.brand?.trim() || null;
    updateData.phone = formData.phone?.trim() || null;

    if (formData.operating_hours?.open && formData.operating_hours?.close) {
      updateData.operating_hours = {
        open: formData.operating_hours.open,
        close: formData.operating_hours.close,
      };
    } else {
      updateData.operating_hours = null;
    }

    if (Array.isArray(formData.services)) {
      updateData.services = formData.services;
    }

    if (validFuelPrices.length > 0) {
      updateData.fuel_prices = validFuelPrices;
    }

    onSave(updateData);
  };

  const handleFuelPriceChange = (fuelType: string, value: string) => {
    setFuelPrices((prev) =>
      prev.map((fp) =>
        fp.fuel_type === fuelType ? { ...fp, price: value } : fp
      )
    );
  };

  const handleAddCustomFuelType = () => {
    if (!newFuelType.trim()) {
      alert('Please enter a fuel type name');
      return;
    }

    if (fuelPrices.some((fp) => fp.fuel_type.toLowerCase() === newFuelType.trim().toLowerCase())) {
      alert('This fuel type already exists');
      return;
    }

    setFuelPrices((prev) => [...prev, { fuel_type: newFuelType.trim(), price: '' }]);
    setNewFuelType('');
    setShowCustomInput(false);
  };

  const handleRemoveFuelType = async (fuelType: string) => {
    if (!window.confirm(`Are you sure you want to remove ${fuelType} from this station?`)) {
      return;
    }

    const apiKey = localStorage.getItem('owner_api_key');
    const subdomain = localStorage.getItem('owner_subdomain');

    try {
      const existingFuelPrice = station.fuel_prices?.find((fp) => fp.fuel_type === fuelType);

      if (existingFuelPrice) {
        await ownerApi.deleteFuelPrice(station.id, fuelType, apiKey || '', subdomain || '');
        console.log(`✅ ${fuelType} deleted from database`);
      }

      setFuelPrices((prev) => prev.filter((fp) => fp.fuel_type !== fuelType));
    } catch (error: any) {
      console.error('Error deleting fuel price:', error);
      alert(`Failed to delete ${fuelType}: ${error.message || 'Unknown error'}`);
    }
  };

  const handleAddPresetFuelType = (fuelType: string) => {
    if (fuelPrices.some((fp) => fp.fuel_type === fuelType)) {
      return;
    }
    setFuelPrices((prev) => [...prev, { fuel_type: fuelType, price: '' }]);
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>✏️ Edit Station</h2>
          <button className="modal-close" onClick={onClose}>
            ×
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-form">
          <div className="form-section">
            <h3>Basic Information</h3>

            <div className="form-group">
              <label>Station Name *</label>
              <input
                type="text"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                required
              />
            </div>

            <div className="form-group">
              <label>Brand</label>
              <input
                type="text"
                value={formData.brand}
                onChange={(e) => setFormData({ ...formData, brand: e.target.value })}
                placeholder="e.g., Shell, Petron, Caltex"
              />
            </div>

            <div className="form-group">
              <label>Address *</label>
              <input
                type="text"
                value={formData.address}
                onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                required
              />
            </div>

            <div className="form-group">
              <label>Phone Number</label>
              <input
                type="tel"
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                placeholder="e.g., +63 912 345 6789"
              />
            </div>
          </div>

          <div className="form-section">
            <h3>Operating Hours</h3>
            <div className="form-row">
              <div className="form-group">
                <label>Open Time</label>
                <input
                  type="time"
                  value={formData.operating_hours.open}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      operating_hours: { ...formData.operating_hours, open: e.target.value },
                    })
                  }
                />
              </div>
              <div className="form-group">
                <label>Close Time</label>
                <input
                  type="time"
                  value={formData.operating_hours.close}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      operating_hours: { ...formData.operating_hours, close: e.target.value },
                    })
                  }
                />
              </div>
            </div>
          </div>

          <div className="form-section">
            <h3>Fuel Prices (₱ per Liter)</h3>
            <p className="form-hint">Add fuel types your station offers and set their prices</p>

            {fuelPrices.map((fuelPrice) => (
              <div key={fuelPrice.fuel_type} className="fuel-price-input-row">
                <div className="form-group" style={{ flex: 1, marginBottom: 0 }}>
                  <label>{fuelPrice.fuel_type}</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={fuelPrice.price}
                    onChange={(e) => handleFuelPriceChange(fuelPrice.fuel_type, e.target.value)}
                    placeholder={`Enter ${fuelPrice.fuel_type} price`}
                  />
                </div>
                <button
                  type="button"
                  className="remove-fuel-button"
                  onClick={() => handleRemoveFuelType(fuelPrice.fuel_type)}
                  title="Remove this fuel type"
                >
                  🗑️
                </button>
              </div>
            ))}

            <div className="preset-fuel-types">
              <label style={{ fontSize: '13px', color: '#718096', marginBottom: '8px', display: 'block' }}>
                Quick Add:
              </label>
              <div className="preset-buttons">
                {PRESET_FUEL_TYPES.filter(
                  (preset) => !fuelPrices.some((fp) => fp.fuel_type === preset)
                ).map((fuelType) => (
                  <button
                    key={fuelType}
                    type="button"
                    className="preset-fuel-button"
                    onClick={() => handleAddPresetFuelType(fuelType)}
                  >
                    + {fuelType}
                  </button>
                ))}
              </div>
            </div>

            {showCustomInput ? (
              <div className="custom-fuel-input">
                <input
                  type="text"
                  value={newFuelType}
                  onChange={(e) => setNewFuelType(e.target.value)}
                  placeholder="Enter custom fuel type name"
                  autoFocus
                />
                <button
                  type="button"
                  className="add-custom-button"
                  onClick={handleAddCustomFuelType}
                >
                  Add
                </button>
                <button
                  type="button"
                  className="cancel-custom-button"
                  onClick={() => {
                    setShowCustomInput(false);
                    setNewFuelType('');
                  }}
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="add-custom-fuel-type-button"
                onClick={() => setShowCustomInput(true)}
              >
                ➕ Add Custom Fuel Type
              </button>
            )}
          </div>

          <div className="modal-actions">
            <button
              type="button"
              onClick={onClose}
              className="cancel-button"
              disabled={isSaving}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="save-button"
              disabled={isSaving}
            >
              {isSaving ? (
                <>
                  <span className="spinner-small"></span>
                  Saving Changes...
                </>
              ) : (
                <>💾 Save Changes</>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default EditStationModal;

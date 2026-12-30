import React from 'react';

const LABEL_MAP = {
  servingSize: 'Serving Size',
  serving_size: 'Serving Size',
  calories: 'Calories',
  caloriesFromFat: 'Calories from Fat',
  totalFat: 'Total Fat',
  saturatedFat: 'Saturated Fat',
  transFat: 'Trans Fat',
  polyunsaturatedFat: 'Polyunsaturated Fat',
  monounsaturatedFat: 'Monounsaturated Fat',
  cholesterol: 'Cholesterol',
  sodium: 'Sodium',
  potassium: 'Potassium',
  totalCarbohydrate: 'Total Carbohydrate',
  totalCarbs: 'Total Carbohydrate',
  dietaryFiber: 'Dietary Fiber',
  sugars: 'Total Sugars',
  addedSugars: 'Added Sugars',
  protein: 'Protein',
  vitaminA: 'Vitamin A',
  vitaminC: 'Vitamin C',
  vitaminD: 'Vitamin D',
  calcium: 'Calcium',
  iron: 'Iron',
  ingredients: 'Ingredients',
  allergens: 'Allergens',
};

function formatFieldLabel(key) {
  if (LABEL_MAP[key]) return LABEL_MAP[key];
  return String(key)
    .replace(/_/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/\b\w/g, c => c.toUpperCase());
}

export default function NutritionModal({ isOpen, onClose, item }) {
  if (!isOpen || !item || !item.nutrition) return null;

  const entries = Object.entries(item.nutrition).filter(
    ([, val]) => val !== null && val !== undefined && String(val).trim() !== ''
  );

  return (
    <div className="modal-overlay" onClick={onClose} style={{ zIndex: 1250 }}>
      <div className="modal-box" onClick={e => e.stopPropagation()} style={{ maxWidth: 460, maxHeight: '85vh', overflowY: 'auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, borderBottom: '2px solid #1E293B', paddingBottom: 10 }}>
          <div>
            <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: '#1E293B' }}>
              Nutrition Facts
            </h3>
            <span style={{ fontSize: 12.5, color: '#006D77', fontWeight: 600 }}>
              {item.name}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{ background: 'none', border: 'none', fontSize: 22, cursor: 'pointer', color: '#64748B' }}
          >
            &times;
          </button>
        </div>

        {entries.length === 0 ? (
          <p style={{ fontSize: 13, color: '#64748B', textAlign: 'center', padding: 16 }}>
            No nutrition details provided for this item.
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 18 }}>
            {entries.map(([key, value]) => (
              <div
                key={key}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  gap: 12,
                  padding: '6px 8px',
                  borderBottom: '1px solid #F1F5F9',
                  fontSize: 13,
                }}
              >
                <span style={{ fontWeight: 600, color: '#334155' }}>{formatFieldLabel(key)}</span>
                <span style={{ color: '#475569', textAlign: 'right' }}>
                  {Array.isArray(value) ? value.join(', ') : String(value)}
                </span>
              </div>
            ))}
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="button" className="btn-primary" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

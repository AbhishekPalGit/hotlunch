import React, { useState, useEffect } from 'react';
import { toast } from 'react-toastify';
import {
  getPaymentGatewaysApi,
  getSavedCardsApi,
  topupCreditApi,
} from '../services/api';
import {
  validateCardInput,
  detectCardBrand,
  formatAcceptedCardTypes,
  extractErrorInfo,
  isMasterLoginSession,
  getStoredTenant,
} from '../utils/validation';
import CustomSelect from './CustomSelect';

const formatCardNum = (val) => {
  const digits = String(val || '').replace(/\D/g, '').slice(0, 19);
  return digits.replace(/(\d{4})/g, '$1 ').trim();
};

export default function TopUpModal({
  isOpen,
  onClose,
  initialAmount = '',
  deficit = 0,
  campusId = null,
  isMasterLogin: propIsMasterLogin,
  onSuccess,
}) {
  const isMasterLogin = propIsMasterLogin ?? isMasterLoginSession();
  const tenant = getStoredTenant();

  const [amount, setAmount] = useState(initialAmount || '');
  const [gateways, setGateways] = useState([]);
  const [selectedGateway, setSelectedGateway] = useState(null);
  const [savedCards, setSavedCards] = useState([]);
  const [selectedSavedCardId, setSelectedSavedCardId] = useState('new');
  const [loadingGateways, setLoadingGateways] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [card, setCard] = useState({
    nameOnCard: '',
    cardNumber: '',
    expMonth: '',
    expYear: '',
    cvv: '',
    billingZip: '',
  });
  const [saveCard, setSaveCard] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setAmount(initialAmount || (deficit > 0 ? deficit.toFixed(2) : '25.00'));
    setLoadingGateways(true);

    Promise.allSettled([
      getPaymentGatewaysApi(campusId),
      getSavedCardsApi(),
    ])
      .then(([gwRes, scRes]) => {
        let rawGws = [];
        if (gwRes.status === 'fulfilled' && gwRes.value) {
          const d = gwRes.value;
          rawGws = Array.isArray(d)
            ? d
            : Array.isArray(d.data)
              ? d.data
              : Array.isArray(d.gateways)
                ? d.gateways
                : Array.isArray(d.data?.gateways)
                  ? d.data.gateways
                  : [];
        }
        // Filter to card-capable gateways for top-up (exclude wallet credits id=7)
        const cardGws = rawGws
          .map((gw, idx) => {
            const id = gw.id ?? gw.pgId ?? gw.gatewayId ?? (idx + 1);
            const rawName = String(gw.name || gw.title || gw.pgTitle || gw.gatewayName || '').trim();
            const lower = rawName.toLowerCase();
            const isWallet = id === 7 || lower.includes('wallet') || lower.includes('credit');
            const isPayPal = id === 8 || lower.includes('paypal');
            return {
              id,
              name: rawName || `Gateway #${id}`,
              isWallet,
              isPayPal,
              acceptedCardTypes: Array.isArray(gw.acceptedCardTypes) ? gw.acceptedCardTypes : null,
              supportsSavedCards: Boolean(gw.supportsSavedCards),
              coFeeEnabled: Boolean(gw.coFeeEnabled || gw.feeEnabled),
              coFeeType: gw.coFeeType !== undefined ? parseInt(gw.coFeeType, 10) : 1,
              coFee: parseFloat(gw.coFee || gw.fee || 0),
            };
          })
          .filter(g => !g.isWallet && !g.isPayPal);

        setGateways(cardGws);
        setSelectedGateway(cardGws[0] || null);

        if (scRes.status === 'fulfilled' && scRes.value) {
          const sd = scRes.value;
          const list = Array.isArray(sd)
            ? sd
            : Array.isArray(sd.data)
              ? sd.data
              : Array.isArray(sd.cards)
                ? sd.cards
                : Array.isArray(sd.data?.cards)
                  ? sd.data.cards
                  : [];
          setSavedCards(list);
          if (list.length > 0 && (list[0].id || list[0].savedCardId)) {
            setSelectedSavedCardId(list[0].id || list[0].savedCardId);
          } else {
            setSelectedSavedCardId('new');
          }
        }
      })
      .finally(() => setLoadingGateways(false));
  }, [isOpen, initialAmount, deficit, campusId]);

  if (!isOpen) return null;

  const brand = detectCardBrand(card.cardNumber);
  const isAmex = brand.key === 'amex';

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isMasterLogin) {
      toast.error('Wallet top-up is restricted during Admin / Master Login sessions.');
      return;
    }

    const amt = parseFloat(amount);
    if (isNaN(amt) || amt <= 0) {
      toast.warn('Please enter a valid top-up amount.');
      return;
    }

    if (!selectedGateway) {
      toast.error('No card payment gateway is available for top-up.');
      return;
    }

    let payload = null;
    if (selectedSavedCardId && selectedSavedCardId !== 'new') {
      payload = {
        amount: amt,
        paymentMethod: 'saved_card',
        gateway: selectedGateway.id,
        savedCardId: selectedSavedCardId,
      };
    } else {
      const check = validateCardInput({
        cardNumber: card.cardNumber,
        expMonth: card.expMonth,
        expYear: card.expYear,
        cvv: card.cvv,
        nameOnCard: card.nameOnCard,
        billingZip: card.billingZip,
        acceptedCardTypes: selectedGateway.acceptedCardTypes,
        requireName: true,
        requireZip: false,
      });

      if (!check.valid) {
        toast.warn(check.message);
        return;
      }

      payload = {
        amount: amt,
        paymentMethod: 'card',
        gateway: selectedGateway.id,
        card: {
          cardNumber: check.cleanCard,
          expMonth: check.expMonth,
          expYear: check.expYear,
          cvv: check.cvv,
          nameOnCard: card.nameOnCard.trim(),
          ...(card.billingZip.trim() ? { billingZip: card.billingZip.trim() } : {}),
        },
        saveCard: Boolean(saveCard),
      };
    }

    setSubmitting(true);
    try {
      const res = await topupCreditApi(payload);
      if (res && res.status !== 'failure' && res.status !== 'error' && (res.status === 'success' || res.newBalance !== undefined || res.transactionId)) {
        toast.success(`Successfully added $${amt.toFixed(2)} to your wallet!`);
        if (onSuccess) onSuccess(res, amt);
        onClose();
      } else {
        toast.error(res?.message || 'Could not complete wallet top-up.');
      }
    } catch (err) {
      const info = extractErrorInfo(err);
      if (info.errorCode === 'err_credit_disabled') {
        toast.error('Adding wallet credits online is currently disabled for your school/campus.');
      } else if (info.errorCode === 'err_master_restricted') {
        toast.error('Wallet top-up is blocked during Admin / Master Login sessions.');
      } else {
        toast.error(info.message || 'Failed to top up wallet.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={() => !submitting && onClose()} style={{ zIndex: 1200 }}>
      <div className="modal-box" onClick={e => e.stopPropagation()} style={{ maxWidth: 480, maxHeight: '90vh', overflowY: 'auto' }}>
        <h2 style={{ fontSize: 18, fontWeight: 700, color: '#006D77', marginBottom: 6 }}>
          Top Up Wallet Credits
        </h2>
        <p style={{ color: '#64748B', fontSize: 13, marginBottom: 14 }}>
          Add funds securely using your credit or debit card.
        </p>

        {isMasterLogin ? (
          <div style={{
            background: '#FEF3C7',
            border: '1px solid #FCD34D',
            color: '#92400E',
            padding: '12px 14px',
            borderRadius: 8,
            fontSize: 13,
            marginBottom: 16,
          }}>
            Credit top-ups are disabled during Admin / Master Login sessions.
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            {tenant?.payinfo && (
              <div style={{
                background: '#F0FDFA',
                border: '1px solid #99F6E4',
                color: '#115E59',
                padding: '8px 12px',
                borderRadius: 8,
                fontSize: 12,
                marginBottom: 14,
                whiteSpace: 'pre-wrap',
              }}>
                {tenant.payinfo}
              </div>
            )}

            <div className="form-group" style={{ marginBottom: 12 }}>
              <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, marginBottom: 5 }}>
                Amount ($)
              </label>
              <input
                type="number"
                step="0.01"
                min="1"
                className="checkout-card-input"
                placeholder="0.00"
                value={amount}
                onChange={e => setAmount(e.target.value)}
                required
                style={{ fontSize: 15, padding: '9px 12px' }}
              />
            </div>

            <div style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
              {deficit > 0 && (
                <button
                  type="button"
                  className="btn-cancel"
                  style={{ fontSize: 12, padding: '4px 10px', borderColor: '#006D77', color: '#006D77', fontWeight: 600 }}
                  onClick={() => setAmount(deficit.toFixed(2))}
                >
                  Exact Needed (${deficit.toFixed(2)})
                </button>
              )}
              {[25, 50, 100].map(v => (
                <button
                  key={v}
                  type="button"
                  className="btn-cancel"
                  style={{ fontSize: 12, padding: '4px 12px' }}
                  onClick={() => setAmount(v.toFixed(2))}
                >
                  +${v}
                </button>
              ))}
            </div>

            {loadingGateways ? (
              <div style={{ padding: 14, textAlign: 'center', color: '#64748B', fontSize: 13 }}>
                Loading payment gateways...
              </div>
            ) : gateways.length === 0 ? (
              <div style={{
                background: '#FEF2F2',
                border: '1px solid #FECACA',
                color: '#991B1B',
                padding: '10px 12px',
                borderRadius: 8,
                fontSize: 12.5,
                marginBottom: 16,
              }}>
                No online card gateway is currently enabled for wallet top-ups.
              </div>
            ) : (
              <>
                {gateways.length > 1 && (
                  <div style={{ marginBottom: 12 }}>
                    <label className="checkout-card-label">Payment Gateway</label>
                    <CustomSelect
                      className="checkout-card-input"
                      value={selectedGateway?.id || ''}
                      onChange={e => setSelectedGateway(gateways.find(g => String(g.id) === String(e.target.value)) || null)}
                    >
                      {gateways.map(g => (
                        <option key={g.id} value={g.id}>
                          {g.name}
                          {g.coFeeEnabled && g.coFee > 0
                            ? ` (${g.coFeeType === 1 ? `+${g.coFee}%` : `+$${g.coFee.toFixed(2)}`} fee)`
                            : ''}
                        </option>
                      ))}
                    </CustomSelect>
                  </div>
                )}

                {selectedGateway?.acceptedCardTypes && selectedGateway.acceptedCardTypes.length > 0 && (
                  <div style={{ fontSize: 11.5, color: '#64748B', marginBottom: 10 }}>
                    Accepted cards: <strong>{formatAcceptedCardTypes(selectedGateway.acceptedCardTypes)}</strong>
                  </div>
                )}

                {savedCards.length > 0 && (
                  <div className="checkout-saved-cards-wrap">
                    <label className="checkout-card-label">Select Card</label>
                    {savedCards.map(sc => {
                      const scId = sc.id || sc.savedCardId;
                      const isSel = String(selectedSavedCardId) === String(scId);
                      const last4 = sc.last4 || sc.lastFour || sc.cardNumber?.slice(-4) || '••••';
                      return (
                        <label key={scId} className={`checkout-saved-card-radio ${isSel ? 'selected' : ''}`}>
                          <input
                            type="radio"
                            name="topupSavedCard"
                            checked={isSel}
                            onChange={() => setSelectedSavedCardId(scId)}
                          />
                          <span>
                            <strong>{sc.brand || sc.cardType || 'Card'}</strong> ending in <strong>{last4}</strong>
                          </span>
                        </label>
                      );
                    })}
                    <label className={`checkout-saved-card-radio ${selectedSavedCardId === 'new' ? 'selected' : ''}`}>
                      <input
                        type="radio"
                        name="topupSavedCard"
                        checked={selectedSavedCardId === 'new'}
                        onChange={() => setSelectedSavedCardId('new')}
                      />
                      <span>Use a new credit or debit card</span>
                    </label>
                  </div>
                )}

                {(savedCards.length === 0 || selectedSavedCardId === 'new') && (
                  <div className="checkout-card-input-box" style={{ marginBottom: 16 }}>
                    <div className="checkout-card-row">
                      <label className="checkout-card-label">Cardholder Name</label>
                      <input
                        type="text"
                        className="checkout-card-input"
                        placeholder="e.g. Jane Doe"
                        value={card.nameOnCard}
                        onChange={e => setCard(p => ({ ...p, nameOnCard: e.target.value }))}
                      />
                    </div>
                    <div className="checkout-card-row">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <label className="checkout-card-label">Card Number</label>
                        {brand.label && (
                          <span className="checkout-card-brand-badge">{brand.label}</span>
                        )}
                      </div>
                      <input
                        type="text"
                        maxLength={23}
                        className="checkout-card-input"
                        placeholder={isAmex ? '15-digit Amex number' : 'Card Number'}
                        value={card.cardNumber}
                        onChange={e => setCard(p => ({ ...p, cardNumber: formatCardNum(e.target.value) }))}
                      />
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1.1fr', gap: 8 }}>
                      <div>
                        <label className="checkout-card-label">Month</label>
                        <CustomSelect
                          className="checkout-card-input"
                          minMenuWidth={84}
                          value={card.expMonth}
                          onChange={e => setCard(p => ({ ...p, expMonth: e.target.value }))}
                        >
                          <option value="">MM</option>
                          {['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12'].map(m => (
                            <option key={m} value={m}>{m}</option>
                          ))}
                        </CustomSelect>
                      </div>
                      <div>
                        <label className="checkout-card-label">Year</label>
                        <CustomSelect
                          className="checkout-card-input"
                          minMenuWidth={92}
                          value={card.expYear}
                          onChange={e => setCard(p => ({ ...p, expYear: e.target.value }))}
                        >
                          <option value="">YYYY</option>
                          {Array.from({ length: 12 }, (_, i) => String(new Date().getFullYear() + i)).map(y => (
                            <option key={y} value={y}>{y}</option>
                          ))}
                        </CustomSelect>
                      </div>
                      <div>
                        <label className="checkout-card-label">{isAmex ? 'CVV (4)' : 'CVV (3)'}</label>
                        <input
                          type="password"
                          maxLength={isAmex ? 4 : 3}
                          placeholder={isAmex ? '1234' : '123'}
                          className="checkout-card-input"
                          value={card.cvv}
                          onChange={e => setCard(p => ({ ...p, cvv: e.target.value.replace(/\D/g, '').slice(0, isAmex ? 4 : 3) }))}
                        />
                      </div>
                      <div>
                        <label className="checkout-card-label">ZIP</label>
                        <input
                          type="text"
                          maxLength={10}
                          placeholder="90210"
                          className="checkout-card-input"
                          value={card.billingZip}
                          onChange={e => setCard(p => ({ ...p, billingZip: e.target.value }))}
                        />
                      </div>
                    </div>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#475569', marginTop: 10, cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={saveCard}
                        onChange={e => setSaveCard(e.target.checked)}
                        style={{ accentColor: '#006D77' }}
                      />
                      <span>Save card for future payments</span>
                    </label>
                  </div>
                )}
              </>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button type="button" className="btn-cancel" disabled={submitting} onClick={onClose}>
                Cancel
              </button>
              <button
                type="submit"
                className="btn-primary"
                disabled={submitting || gateways.length === 0}
              >
                {submitting ? 'Processing...' : 'Add Funds'}
              </button>
            </div>
          </form>
        )}

        {isMasterLogin && (
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn-cancel" onClick={onClose}>Close</button>
          </div>
        )}
      </div>
    </div>
  );
}

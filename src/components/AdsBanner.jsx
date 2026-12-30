import React, { useState, useEffect, useRef } from 'react';
import { getAdsDisplayApi, trackAdViewApi, trackAdClickApi } from '../services/api';

export default function AdsBanner({ campusId = null }) {
  const [ads, setAds] = useState([]);
  const [enabled, setEnabled] = useState(false);
  const trackedViewsRef = useRef(new Set());

  useEffect(() => {
    let mounted = true;
    const loadAds = async () => {
      try {
        const res = await getAdsDisplayApi(campusId);
        if (!mounted || !res) return;
        const isAdsEnabled = res.adsEnabled !== false && res.adsEnabled !== 0;
        const list = Array.isArray(res.data) ? res.data : [];
        setEnabled(isAdsEnabled && list.length > 0);
        setAds(list);

        // Track impression views once per ad id
        if (isAdsEnabled && list.length > 0) {
          list.forEach((ad) => {
            const adId = ad.id || ad.adId;
            if (adId && !trackedViewsRef.current.has(adId)) {
              trackedViewsRef.current.add(adId);
              trackAdViewApi(adId).catch(() => {});
            }
          });
        }
      } catch (err) {
        // Silently ignore if ads endpoint disabled/unavailable
      }
    };
    loadAds();
    return () => {
      mounted = false;
    };
  }, [campusId]);

  const handleAdClick = async (ad) => {
    const adId = ad.id || ad.adId;
    let targetUrl = ad.link || '';
    if (adId) {
      try {
        const res = await trackAdClickApi(adId);
        if (res?.link) targetUrl = res.link;
        else if (res?.data?.link) targetUrl = res.data.link;
      } catch (err) {
        // Fallback to ad.link
      }
    }
    if (targetUrl && /^https?:\/\//i.test(targetUrl)) {
      window.open(targetUrl, '_blank', 'noopener,noreferrer');
    }
  };

  if (!enabled || ads.length === 0) return null;

  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: ads.length === 1 ? '1fr' : 'repeat(auto-fit, minmax(280px, 1fr))',
        gap: 14,
        marginBottom: 16,
      }}
    >
      {ads.map((ad, idx) => {
        const imgSrc = ad.imageUrl || ad.thumbUrl || '';
        const hasLink = Boolean(ad.link);
        return (
          <div
            key={ad.id || idx}
            onClick={() => handleAdClick(ad)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 14,
              background: '#FFFFFF',
              border: '1px solid #E2E8F0',
              borderRadius: 12,
              padding: '12px 16px',
              cursor: hasLink ? 'pointer' : 'default',
              boxShadow: '0 1px 4px rgba(0, 0, 0, 0.04)',
              transition: 'border-color 0.15s ease',
            }}
          >
            {imgSrc && (
              <img
                src={imgSrc}
                alt={ad.description || 'Sponsored'}
                style={{
                  width: 84,
                  height: 58,
                  objectFit: 'cover',
                  borderRadius: 8,
                  flexShrink: 0,
                  background: '#F8FAFC',
                }}
              />
            )}
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                <span
                  style={{
                    fontSize: 10,
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: 0.5,
                    color: '#64748B',
                    background: '#F1F5F9',
                    padding: '1px 6px',
                    borderRadius: 4,
                  }}
                >
                  Sponsored
                </span>
              </div>
              {ad.description && (
                <div style={{ fontSize: 13, fontWeight: 500, color: '#1E293B', lineHeight: 1.4 }}>
                  {ad.description}
                </div>
              )}
            </div>
            {hasLink && (
              <span style={{ color: '#006D77', fontSize: 16, flexShrink: 0 }}>
                <i className="lni lni-arrow-right" />
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

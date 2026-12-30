import React, { useState, useEffect, useRef } from 'react';
import { toast } from 'react-toastify';
import {
  getNotificationsApi,
  getNotificationDetailApi,
  dismissNotificationApi,
  dismissNotificationsBulkApi,
} from '../services/api';

function formatNotifDate(val, includeTime = false) {
  if (!val) return '';
  const str = String(val).trim();
  const normalized = str.includes(' ') && !str.includes('T') ? str.replace(' ', 'T') : str;
  const d = new Date(normalized);
  if (isNaN(d.getTime())) return str;
  if (includeTime) {
    return d.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  }
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export default function NotificationCenter() {
  const [activeTab, setActiveTab] = useState('all'); // 'all' | 'inbox'
  const [allNotifications, setAllNotifications] = useState([]);
  const [inboxNotifications, setInboxNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [openDropdown, setOpenDropdown] = useState(false);
  const [activeDetail, setActiveDetail] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [popupQueue, setPopupQueue] = useState([]);
  const [showPopupModal, setShowPopupModal] = useState(false);
  const [dismissing, setDismissing] = useState(false);
  const dropdownRef = useRef(null);
  const popupShownRef = useRef(false);

  const normalizeResponse = (res) => {
    if (!res) return { list: [], unread: 0 };
    const list = Array.isArray(res.data)
      ? res.data
      : Array.isArray(res.notifications)
        ? res.notifications
        : Array.isArray(res)
          ? res
          : [];
    const unread =
      res.unreadCount !== undefined
        ? Number(res.unreadCount)
        : list.filter(n => !n.isRead).length;
    return { list, unread };
  };

  // Initial load: fetch mode=all (for bell badge) and mode=popup (for dashboard/login announcement modal)
  const fetchInitialNotifications = async () => {
    setLoading(true);
    try {
      const [allRes, popupRes] = await Promise.allSettled([
        getNotificationsApi('all'),
        !popupShownRef.current ? getNotificationsApi('popup') : Promise.resolve(null),
      ]);

      if (allRes.status === 'fulfilled' && allRes.value) {
        const { list, unread } = normalizeResponse(allRes.value);
        setAllNotifications(list);
        setUnreadCount(unread);
      }

      if (!popupShownRef.current && popupRes.status === 'fulfilled' && popupRes.value) {
        const { list: pList } = normalizeResponse(popupRes.value);
        if (pList.length > 0) {
          popupShownRef.current = true;
          setPopupQueue(pList);
          setShowPopupModal(true);
        }
      }
    } catch (err) {
      console.log('Notifications fetch notice:', err);
    } finally {
      setLoading(false);
    }
  };

  // Fetch specific tab list when bell dropdown opens or tab switches
  const fetchTabNotifications = async (mode) => {
    setLoading(true);
    try {
      const res = await getNotificationsApi(mode);
      const { list, unread } = normalizeResponse(res);
      if (mode === 'inbox') {
        setInboxNotifications(list);
      } else {
        setAllNotifications(list);
        setUnreadCount(unread);
      }
    } catch (err) {
      console.log(`Notifications (${mode}) fetch notice:`, err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchInitialNotifications();
  }, []);

  // Close dropdown when clicking outside
  useEffect(() => {
    if (!openDropdown) return;
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setOpenDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [openDropdown]);

  // Apply dismissedIds + readAt across local states
  const applyDismissedLocally = (dismissedIds, readAt) => {
    const idSet = new Set(dismissedIds.map(id => String(id)));
    const timestamp = readAt || new Date().toISOString();

    let newlyReadCount = 0;
    const newlyReadItems = [];

    setAllNotifications(prev =>
      prev.map(n => {
        if (idSet.has(String(n.id))) {
          if (!n.isRead) {
            newlyReadCount += 1;
            newlyReadItems.push({ ...n, isRead: true, readAt: timestamp });
          }
          return { ...n, isRead: true, readAt: timestamp };
        }
        return n;
      })
    );

    setPopupQueue(prev => {
      const remaining = prev.filter(n => !idSet.has(String(n.id)));
      if (remaining.length === 0) setShowPopupModal(false);
      return remaining;
    });

    if (newlyReadItems.length > 0) {
      setInboxNotifications(prev => {
        const existingIds = new Set(prev.map(n => String(n.id)));
        const additions = newlyReadItems.filter(n => !existingIds.has(String(n.id)));
        return [...additions, ...prev];
      });
    }

    setUnreadCount(prev => Math.max(0, prev - (newlyReadCount || dismissedIds.length)));

    setActiveDetail(prev => {
      if (prev && idSet.has(String(prev.id))) {
        return { ...prev, isRead: true, readAt: timestamp };
      }
      return prev;
    });
  };

  // Click notification -> GET /api/v1/notifications/{notification_id}
  const handleOpenNotification = async (notif) => {
    const id = notif.id;
    setActiveDetail(notif);
    if (!id) return;
    setLoadingDetail(true);
    try {
      const res = await getNotificationDetailApi(id);
      const detail = res?.data || res;
      if (detail && typeof detail === 'object') {
        setActiveDetail({ ...notif, ...detail });
      }
    } catch (err) {
      console.log('Notification detail notice:', err);
    } finally {
      setLoadingDetail(false);
    }
  };

  // Single dismiss: POST /api/v1/notifications/{id}/dismiss
  const handleDismissSingle = async (id, e) => {
    if (e) e.stopPropagation();
    if (!id || dismissing) return;
    setDismissing(true);
    try {
      const res = await dismissNotificationApi(id);
      const dismissedIds = Array.isArray(res?.dismissedIds) && res.dismissedIds.length > 0
        ? res.dismissedIds
        : [id];
      applyDismissedLocally(dismissedIds, res?.readAt);
    } catch (err) {
      toast.error('Could not dismiss notification.');
    } finally {
      setDismissing(false);
    }
  };

  // Batch (or single if 1 item) dismiss:
  // 1 item -> POST /api/v1/notifications/{id}/dismiss
  // >1 items -> POST /api/v1/notifications/dismiss { ids }
  const handleDismissMany = async (items) => {
    const ids = (items || []).map(n => n.id).filter(Boolean);
    if (ids.length === 0 || dismissing) {
      setShowPopupModal(false);
      return;
    }

    setDismissing(true);
    try {
      let res;
      if (ids.length === 1) {
        res = await dismissNotificationApi(ids[0]);
      } else {
        res = await dismissNotificationsBulkApi(ids);
      }
      const dismissedIds = Array.isArray(res?.dismissedIds) && res.dismissedIds.length > 0
        ? res.dismissedIds
        : ids;
      applyDismissedLocally(dismissedIds, res?.readAt);
    } catch (err) {
      toast.error('Could not dismiss notifications.');
    } finally {
      setDismissing(false);
    }
  };

  const handleTabSwitch = (nextTab) => {
    setActiveTab(nextTab);
    fetchTabNotifications(nextTab);
  };

  const displayedList = activeTab === 'inbox' ? inboxNotifications : allNotifications;
  const unreadActiveItems = allNotifications.filter(n => !n.isRead);

  return (
    <div ref={dropdownRef} style={{ position: 'relative' }}>
      {/* Navbar Bell Button */}
      <button
        type="button"
        className="navbar-bell"
        onClick={() => {
          const next = !openDropdown;
          setOpenDropdown(next);
          if (next) fetchTabNotifications(activeTab);
        }}
        title="Notifications"
        style={{ position: 'relative' }}
      >
        <i className="lni lni-alarm" />
        {unreadCount > 0 && (
          <span
            style={{
              position: 'absolute',
              top: -4,
              right: -4,
              minWidth: 17,
              height: 17,
              padding: '0 4px',
              borderRadius: 10,
              background: '#E54A4A',
              color: '#FFFFFF',
              fontSize: 10,
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              border: '2px solid #FFFFFF',
            }}
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {/* Full-Height Right Drawer Panel with Active (mode=all) & Read/Past (mode=inbox) Tabs */}
      {openDropdown && (
        <>
          <div
            className="notif-backdrop-anim"
            onClick={() => setOpenDropdown(false)}
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(15, 23, 42, 0.25)',
              zIndex: 1099,
            }}
          />
          <div
            className="notif-drawer-anim"
            style={{
              position: 'fixed',
              top: 0,
              right: 0,
              bottom: 0,
              height: '100vh',
              width: 440,
              maxWidth: '94vw',
              background: '#FFFFFF',
              borderLeft: '1px solid #E2E8F0',
              boxShadow: '-12px 0 36px rgba(15, 23, 42, 0.16)',
              zIndex: 1100,
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
            }}
          >
            {/* Header */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '16px 20px',
                background: '#F8FAFC',
                borderBottom: '1px solid #E2E8F0',
                flexShrink: 0,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 16, fontWeight: 700, color: '#1E293B' }}>
                  Notifications
                </span>
                {unreadCount > 0 && (
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 700,
                      background: '#E6F4F5',
                      color: '#006D77',
                      padding: '2px 8px',
                      borderRadius: 10,
                    }}
                  >
                    {unreadCount} unread
                  </span>
                )}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                {activeTab === 'all' && unreadActiveItems.length > 0 && (
                  <button
                    type="button"
                    disabled={dismissing}
                    onClick={() => handleDismissMany(unreadActiveItems)}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: '#006D77',
                      fontSize: 12.5,
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    Mark All Read
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setOpenDropdown(false)}
                  title="Close"
                  style={{
                    background: '#E2E8F0',
                    border: 'none',
                    borderRadius: '50%',
                    width: 28,
                    height: 28,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 18,
                    color: '#475569',
                    cursor: 'pointer',
                    lineHeight: 1,
                  }}
                >
                  &times;
                </button>
              </div>
            </div>

            {/* Mode Tabs: Active (mode=all) | Read / Past (mode=inbox) */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                borderBottom: '1px solid #E2E8F0',
                background: '#FFFFFF',
                flexShrink: 0,
              }}
            >
              <button
                type="button"
                onClick={() => handleTabSwitch('all')}
                style={{
                  padding: '11px 12px',
                  border: 'none',
                  borderBottom: activeTab === 'all' ? '2px solid #006D77' : '2px solid transparent',
                  background: 'transparent',
                  color: activeTab === 'all' ? '#006D77' : '#64748B',
                  fontWeight: activeTab === 'all' ? 700 : 500,
                  fontSize: 13,
                  cursor: 'pointer',
                }}
              >
                Active ({allNotifications.length})
              </button>
              <button
                type="button"
                onClick={() => handleTabSwitch('inbox')}
                style={{
                  padding: '11px 12px',
                  border: 'none',
                  borderBottom: activeTab === 'inbox' ? '2px solid #006D77' : '2px solid transparent',
                  background: 'transparent',
                  color: activeTab === 'inbox' ? '#006D77' : '#64748B',
                  fontWeight: activeTab === 'inbox' ? 700 : 500,
                  fontSize: 13,
                  cursor: 'pointer',
                }}
              >
                Read / Past
              </button>
            </div>

            {/* Full-Height Scrollable List Body */}
            <div style={{ flex: 1, overflowY: 'auto' }}>
              {loading && displayedList.length === 0 ? (
                <div style={{ padding: 36, textAlign: 'center', color: '#64748B', fontSize: 13.5 }}>
                  Loading notifications...
                </div>
              ) : displayedList.length === 0 ? (
                <div style={{ padding: 48, textAlign: 'center', color: '#94A3B8', fontSize: 13.5 }}>
                  <i className="lni lni-checkmark-circle" style={{ fontSize: 34, display: 'block', marginBottom: 10, color: '#CBD5E1' }} />
                  {activeTab === 'inbox' ? 'No past read notifications yet.' : 'No active notifications right now.'}
                </div>
              ) : (
                displayedList.map((n, idx) => {
                  const nid = n.id || idx;
                  const isUnread = !n.isRead;
                  return (
                    <div
                      key={nid}
                      onClick={() => handleOpenNotification(n)}
                      style={{
                        padding: '14px 20px',
                        borderBottom: '1px solid #F1F5F9',
                        cursor: 'pointer',
                        background: isUnread ? '#F0FDFA' : '#FFFFFF',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'flex-start',
                        gap: 12,
                      }}
                    >
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                          {isUnread && (
                            <span
                              style={{
                                width: 7,
                                height: 7,
                                borderRadius: '50%',
                                background: '#006D77',
                                flexShrink: 0,
                              }}
                            />
                          )}
                          <span style={{ fontSize: 13.5, fontWeight: isUnread ? 700 : 600, color: '#1E293B' }}>
                            {n.title || 'School Notification'}
                          </span>
                        </div>
                        {n.description && (
                          <div
                            style={{
                              fontSize: 12.5,
                              color: '#64748B',
                              lineHeight: 1.5,
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              display: '-webkit-box',
                              WebkitLineClamp: 3,
                              WebkitBoxOrient: 'vertical',
                            }}
                          >
                            {n.description}
                          </div>
                        )}
                        <div style={{ fontSize: 11.5, color: '#94A3B8', marginTop: 6, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                          {n.createdDate && <span>{formatNotifDate(n.createdDate, true)}</span>}
                          {n.isRead && n.readAt && (
                            <span style={{ color: '#059669' }}>✓ Read {formatNotifDate(n.readAt)}</span>
                          )}
                        </div>
                      </div>

                      {isUnread && n.id && (
                        <button
                          type="button"
                          title="Dismiss / Mark as Read"
                          disabled={dismissing}
                          onClick={(e) => handleDismissSingle(n.id, e)}
                          style={{
                            background: '#E6F4F5',
                            border: 'none',
                            borderRadius: 6,
                            color: '#006D77',
                            cursor: 'pointer',
                            padding: '4px 9px',
                            fontSize: 11.5,
                            fontWeight: 600,
                            flexShrink: 0,
                          }}
                        >
                          Got it
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </>
      )}

      {/* Detail View Modal (GET /api/v1/notifications/{notification_id}) */}
      {activeDetail && (
        <div className="modal-overlay notif-backdrop-anim" onClick={() => setActiveDetail(null)} style={{ zIndex: 1200 }}>
          <div className="modal-box notif-modal-anim" onClick={e => e.stopPropagation()} style={{ maxWidth: 480 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: '#006D77' }}>
                  {activeDetail.title || 'Notification'}
                </h3>
                {activeDetail.createdDate && (
                  <div style={{ fontSize: 11.5, color: '#94A3B8', marginTop: 3 }}>
                    Posted {formatNotifDate(activeDetail.createdDate, true)}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setActiveDetail(null)}
                style={{ background: 'none', border: 'none', fontSize: 22, cursor: 'pointer', color: '#64748B', lineHeight: 1 }}
              >
                &times;
              </button>
            </div>

            {loadingDetail ? (
              <p style={{ color: '#64748B', fontSize: 13 }}>Loading details...</p>
            ) : (
              <>
                <p style={{ color: '#334155', fontSize: 14, lineHeight: 1.6, whiteSpace: 'pre-wrap', margin: '12px 0 16px' }}>
                  {activeDetail.description || activeDetail.message || 'No description available.'}
                </p>

                {(activeDetail.sSchedule || activeDetail.eSchedule) && (
                  <div
                    style={{
                      background: '#F8FAFC',
                      border: '1px solid #E2E8F0',
                      borderRadius: 8,
                      padding: '8px 12px',
                      fontSize: 12,
                      color: '#64748B',
                      marginBottom: 16,
                    }}
                  >
                    <strong>Active Window:</strong>{' '}
                    {activeDetail.sSchedule ? formatNotifDate(activeDetail.sSchedule) : '--'}
                    {' – '}
                    {activeDetail.eSchedule ? formatNotifDate(activeDetail.eSchedule) : '--'}
                  </div>
                )}

                {activeDetail.isRead && activeDetail.readAt && (
                  <div style={{ fontSize: 12, color: '#059669', marginBottom: 14 }}>
                    ✓ Read on {formatNotifDate(activeDetail.readAt, true)}
                  </div>
                )}
              </>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button type="button" className="btn-cancel" onClick={() => setActiveDetail(null)}>
                Close
              </button>
              {!activeDetail.isRead && activeDetail.id && (
                <button
                  type="button"
                  className="btn-primary"
                  disabled={dismissing}
                  onClick={async () => {
                    await handleDismissSingle(activeDetail.id);
                    setActiveDetail(null);
                  }}
                >
                  {dismissing ? 'Saving...' : 'Got it'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Popup / Modal on Login or Dashboard (GET /api/v1/notifications?mode=popup) */}
      {showPopupModal && popupQueue.length > 0 && (
        <div
          className="modal-overlay notif-backdrop-anim"
          onClick={() => handleDismissMany(popupQueue)}
          style={{ zIndex: 1250, padding: 16 }}
        >
          <div
            className="modal-box notif-modal-anim"
            onClick={e => e.stopPropagation()}
            style={{
              maxWidth: 560,
              width: '100%',
              height: 'calc(100vh - 32px)',
              maxHeight: 'calc(100vh - 32px)',
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14, flexShrink: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: '50%',
                    background: '#E6F4F5',
                    color: '#006D77',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 18,
                  }}
                >
                  <i className="lni lni-alarm" />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: '#1E293B' }}>
                    School Announcements
                  </h3>
                  <span style={{ fontSize: 12, color: '#64748B' }}>
                    {popupQueue.length} active announcement{popupQueue.length > 1 ? 's' : ''}
                  </span>
                </div>
              </div>
              <button
                type="button"
                disabled={dismissing}
                onClick={() => handleDismissMany(popupQueue)}
                title="Close & Dismiss"
                style={{ background: 'none', border: 'none', fontSize: 22, cursor: 'pointer', color: '#64748B', lineHeight: 1 }}
              >
                &times;
              </button>
            </div>

            <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 20 }}>
              {popupQueue.map((item, idx) => {
                const pid = item.id || idx;
                return (
                  <div
                    key={pid}
                    style={{
                      padding: 14,
                      borderRadius: 10,
                      background: '#F8FAFC',
                      border: '1px solid #E2E8F0',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                      <div>
                        <strong style={{ fontSize: 14, color: '#006D77', display: 'block' }}>
                          {item.title || 'Announcement'}
                        </strong>
                        {item.createdDate && (
                          <span style={{ fontSize: 11, color: '#94A3B8' }}>
                            {formatNotifDate(item.createdDate, true)}
                          </span>
                        )}
                      </div>
                      {popupQueue.length > 1 && item.id && (
                        <button
                          type="button"
                          disabled={dismissing}
                          onClick={() => handleDismissSingle(item.id)}
                          style={{
                            background: '#E6F4F5',
                            border: 'none',
                            borderRadius: 6,
                            padding: '3px 9px',
                            fontSize: 11,
                            fontWeight: 600,
                            color: '#006D77',
                            cursor: 'pointer',
                            flexShrink: 0,
                          }}
                        >
                          Dismiss
                        </button>
                      )}
                    </div>
                    <p style={{ margin: '8px 0 0', fontSize: 13, color: '#334155', lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>
                      {item.description || item.message || ''}
                    </p>
                  </div>
                );
              })}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button
                type="button"
                className="btn-primary"
                disabled={dismissing}
                onClick={() => handleDismissMany(popupQueue)}
              >
                {dismissing ? 'Dismissing...' : 'Got it'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

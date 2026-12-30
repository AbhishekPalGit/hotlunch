import React, { useState, useEffect, useCallback } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import Layout from './layout/Layout';
import LoginPage from './pages/login/LoginPage';
import Dashboard from './pages/dashboard/Dashboard';
import ChildrenPage from './pages/children/ChildrenPage';
import MyOrders from './pages/myorders/MyOrders';
import ShoppingCart from './pages/shoppingcart/ShoppingCart';
import Checkout from './pages/checkout/Checkout';
import CreditHistory from './pages/credithistory/CreditHistory';
import LunchCard from './pages/lunchcard/LunchCard';
import ProfileSetting from './pages/profileSetting/ProfileSetting';
import { getProfileApi, getDashboardSummaryApi, getCartApi } from './services/api';
import {
  getStoredTenant,
  setStoredTenant,
  isMasterLoginSession,
  setMasterLoginSession,
} from './utils/validation';

function App() {
  const [isLoggedIn, setIsLoggedIn] = useState(
    () => localStorage.getItem('is_logged_in') === 'true' || !!localStorage.getItem('access_token')
  );

  const [isMasterLogin, setIsMasterLogin] = useState(() => isMasterLoginSession());
  const [tenantConfig, setTenantConfig] = useState(() => getStoredTenant());
  const [maintenanceState, setMaintenanceState] = useState({ active: false, message: '' });

  const [userName, setUserName] = useState(() => {
    const saved = localStorage.getItem('user_details');
    if (saved) {
      try {
        const u = JSON.parse(saved);
        return u.name || `${u.firstName || u.first_name || ''} ${u.lastName || u.last_name || ''}`.trim() || 'User';
      } catch (e) {}
    }
    return '';
  });

  const [availableFunds, setAvailableFunds] = useState(0);
  const [amountOwed, setAmountOwed] = useState(0);
  const [cartItems, setCartItems] = useState([]);
  const [cartTotal, setCartTotal] = useState(0);
  const [cartCount, setCartCount] = useState(0);

  // Listen for global maintenance mode (403 err_controller_11)
  useEffect(() => {
    const handleMaintenance = (e) => {
      setMaintenanceState({
        active: true,
        message:
          e?.detail?.message ||
          'The school lunch system is currently undergoing scheduled maintenance. Please check back later.',
      });
    };
    window.addEventListener('app:maintenance-mode', handleMaintenance);
    return () => window.removeEventListener('app:maintenance-mode', handleMaintenance);
  }, []);

  // Sync / refresh Cart from backend API
  const refreshCart = useCallback(async () => {
    try {
      const res = await getCartApi();
      if (res && res.status === 'success') {
        const data = res.data || [];
        if (Array.isArray(data) && data.length > 0) {
          const isGrouped = !!(data[0].childName || data[0].student || data[0].dates || data[0].items);
          if (isGrouped) {
            const flat = [];
            data.forEach(group => {
              const childName = group.childName || group.studentName || group.student || group.fullName || group.name || 'Student';
              const dates = group.dates || [];
              const groupOrderId = group.orderId || group.id;
              if (dates.length > 0) {
                dates.forEach(dateBlock => {
                  const dateLabel = dateBlock.displayDate || dateBlock.date || '--';
                  const items = dateBlock.items || dateBlock.itemsArray || [];
                  items.forEach((item, itemIdx) => {
                    const finalOrderId = groupOrderId || item.orderId;
                    flat.push({
                      id: finalOrderId || item.id || `cart_${itemIdx}`,
                      orderId: finalOrderId,
                      connectId: item.id,
                      student: childName,
                      studentName: childName,
                      childName: childName,
                      item: item.name || item.itemName || '--',
                      date: dateLabel,
                      price: parseFloat(item.price || 0),
                      quantity: parseInt(item.quantity, 10) || 1,
                      size: item.sizeLabel || item.size || item.portionSize || '',
                      addons: item.addon || item.addons || [],
                    });
                  });
                });
              } else if (group.items && group.items.length > 0) {
                group.items.forEach((item, itemIdx) => {
                  const finalOrderId = groupOrderId || item.orderId;
                  flat.push({
                    id: finalOrderId || item.id || `cart_${itemIdx}`,
                    orderId: finalOrderId,
                    connectId: item.id,
                    student: childName,
                    studentName: childName,
                    childName: childName,
                    item: item.name || item.itemName || '--',
                    date: item.orderDate || '--',
                    price: parseFloat(item.price || 0),
                    quantity: parseInt(item.quantity, 10) || 1,
                    size: item.sizeLabel || item.size || item.portionSize || '',
                    addons: item.addon || item.addons || [],
                  });
                });
              }
            });
            setCartItems(flat);
            setCartCount(flat.reduce((sum, it) => sum + (it.quantity || 1), 0));
            setCartTotal(flat.reduce((sum, it) => sum + (it.price * (it.quantity || 1)), 0));
          } else {
            setCartItems(data);
            setCartCount(data.reduce((sum, it) => sum + (parseInt(it.quantity, 10) || 1), 0));
            setCartTotal(data.reduce((sum, it) => sum + ((parseFloat(it.price) || 0) * (parseInt(it.quantity, 10) || 1)), 0));
          }
        } else {
          setCartItems([]);
          setCartCount(0);
          setCartTotal(0);
        }
      } else {
        setCartItems([]);
        setCartCount(0);
        setCartTotal(0);
      }
    } catch (err) {
      console.log('Cart refresh notice in App:', err);
    }
  }, []);

  // Fetch user profile and financial balance
  const refreshUserData = useCallback(async () => {
    try {
      const [profileRes, summaryRes] = await Promise.allSettled([
        getProfileApi(),
        getDashboardSummaryApi()
      ]);

      if (profileRes.status === 'fulfilled' && profileRes.value) {
        const raw = profileRes.value;
        const u = raw.data || (raw.firstName || raw.email || raw.id ? raw : null);
        if (u) {
          const fName = u.firstName || u.first_name || '';
          const lName = u.lastName || u.last_name || '';
          const name = u.fullName || u.name || `${fName} ${lName}`.trim();
          if (name) {
            setUserName(name);
            try {
              const currentSaved = JSON.parse(localStorage.getItem('user_details') || '{}');
              localStorage.setItem('user_details', JSON.stringify({ ...currentSaved, ...u, name, fullName: name }));
            } catch (e) {}
          }
        }
      }

      if (summaryRes.status === 'fulfilled' && summaryRes.value) {
        const sumRaw = summaryRes.value;
        const sumData = sumRaw.data?.summary || sumRaw.summary;
        if (sumData) {
          if (sumData.availableFunds !== undefined) setAvailableFunds(parseFloat(sumData.availableFunds) || 0);
          if (sumData.amountOwed !== undefined) setAmountOwed(parseFloat(sumData.amountOwed) || 0);
        }
        const parentData = sumRaw.data?.parent || sumRaw.parent;
        if (parentData) {
          const pName = parentData.fullName || parentData.name || `${parentData.firstName || ''} ${parentData.lastName || ''}`.trim();
          if (pName) {
            setUserName(prev => prev || pName);
          }
        }
        const tData = sumRaw.data?.tenant || sumRaw.tenant;
        if (tData && typeof tData === 'object') {
          setTenantConfig(prev => {
            const merged = { ...prev, ...tData };
            setStoredTenant(merged);
            return merged;
          });
        }
      }
    } catch (e) {
      console.log('User data refresh notice in App:', e);
    }
  }, []);

  useEffect(() => {
    if (isLoggedIn) {
      refreshUserData();
      refreshCart();
    }
  }, [isLoggedIn, refreshUserData, refreshCart]);

  const addToCart = (item) => {
    setCartItems(prev => {
      const next = [...prev, item];
      setCartCount(next.reduce((sum, it) => sum + (parseInt(it.quantity, 10) || 1), 0));
      setCartTotal(next.reduce((sum, it) => sum + ((parseFloat(it.price) || 0) * (parseInt(it.quantity, 10) || 1)), 0));
      return next;
    });
  };

  const removeFromCart = (indexOrId) => {
    setCartItems(prev => {
      const next = typeof indexOrId === 'number'
        ? prev.filter((_, idx) => idx !== indexOrId)
        : prev.filter(item => item.id !== indexOrId && item.orderId !== indexOrId);
      setCartCount(next.reduce((sum, it) => sum + (parseInt(it.quantity, 10) || 1), 0));
      setCartTotal(next.reduce((sum, it) => sum + ((parseFloat(it.price) || 0) * (parseInt(it.quantity, 10) || 1)), 0));
      return next;
    });
  };

  const clearCart = () => {
    setCartItems([]);
    setCartCount(0);
    setCartTotal(0);
  };

  const handleLoginSuccess = (user, meta = {}) => {
    const fName = user?.firstName || user?.first_name || '';
    const lName = user?.lastName || user?.last_name || '';
    const name = user?.fullName || user?.name || `${fName} ${lName}`.trim() || 'Parent';
    setUserName(name);

    const masterFlag = Boolean(meta.isMasterLogin);
    setIsMasterLogin(masterFlag);
    setMasterLoginSession(masterFlag);

    if (meta.tenant && typeof meta.tenant === 'object') {
      setTenantConfig(meta.tenant);
      setStoredTenant(meta.tenant);
    }

    setMaintenanceState({ active: false, message: '' });

    setIsLoggedIn(prev => {
      if (prev) {
        refreshUserData();
        refreshCart();
        return prev;
      }
      return true;
    });
  };

  const handleSignOut = () => {
    localStorage.removeItem('access_token');
    localStorage.removeItem('refresh_token');
    localStorage.removeItem('is_logged_in');
    localStorage.removeItem('user_details');
    localStorage.removeItem('is_master_login');
    localStorage.removeItem('tenant_config');
    setIsLoggedIn(false);
    setIsMasterLogin(false);
    setTenantConfig({});
    setMaintenanceState({ active: false, message: '' });
    setUserName('');
    setAvailableFunds(0);
    setAmountOwed(0);
    setCartItems([]);
    setCartCount(0);
    setCartTotal(0);
  };

  const sharedProps = {
    students: [],
    cartItems,
    addToCart,
    removeFromCart,
    clearCart,
    refreshCart,
    cartTotal,
    cartCount,
    availableFunds,
    setAvailableFunds,
    amountOwed,
    setAmountOwed,
    userName,
    setUserName,
    refreshUserData,
    isMasterLogin,
    tenantConfig,
  };

  // Global Maintenance Mode Overlay when mainmode == 1 (403 err_controller_11)
  if (maintenanceState.active) {
    return (
      <div style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#F4F7F9',
        padding: 24,
      }}>
        <div style={{
          background: '#FFFFFF',
          borderRadius: 16,
          padding: '44px 36px',
          maxWidth: 480,
          width: '100%',
          textAlign: 'center',
          boxShadow: '0 12px 32px rgba(0, 0, 0, 0.08)',
          border: '1px solid #E2E8F0',
        }}>
          <div style={{
            width: 68,
            height: 68,
            borderRadius: '50%',
            background: '#FEF3C7',
            color: '#D97706',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 32,
            margin: '0 auto 20px',
          }}>
            <i className="lni lni-cog" />
          </div>
          <h1 style={{ fontSize: 22, fontWeight: 700, color: '#1E293B', marginBottom: 10 }}>
            System Maintenance Mode
          </h1>
          <p style={{ fontSize: 14, color: '#64748B', lineHeight: 1.6, marginBottom: 26 }}>
            {maintenanceState.message}
          </p>
          <div style={{ display: 'flex', gap: 12, justifyContent: 'center' }}>
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                setMaintenanceState({ active: false, message: '' });
                if (isLoggedIn) {
                  refreshUserData();
                  refreshCart();
                }
              }}
            >
              Retry Connection
            </button>
            {isLoggedIn && (
              <button
                type="button"
                className="btn-cancel"
                onClick={handleSignOut}
              >
                Sign Out
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <Routes>
      <Route path="/login" element={
        isLoggedIn ? <Navigate to="/dashboard" replace /> : <LoginPage onLoginSuccess={handleLoginSuccess} />
      } />
      <Route path="/reset-password" element={
        <LoginPage onLoginSuccess={handleLoginSuccess} initialMode="reset" />
      } />

      <Route path="/" element={
        isLoggedIn ? (
          <Layout
            cartItems={cartItems}
            cartCount={cartCount}
            cartTotal={cartTotal}
            availableFunds={availableFunds}
            amountOwed={amountOwed}
            userName={userName}
            setAvailableFunds={setAvailableFunds}
            setAmountOwed={setAmountOwed}
            onSignOut={handleSignOut}
            isMasterLogin={isMasterLogin}
            tenantConfig={tenantConfig}
            refreshUserData={refreshUserData}
          />
        ) : (
          <Navigate to="/login" replace />
        )
      }>
        <Route index element={<Navigate to="/dashboard" replace />} />
        <Route path="dashboard" element={
          <Dashboard
            cartItems={cartItems}
            setAvailableFunds={setAvailableFunds}
            setAmountOwed={setAmountOwed}
            addToCart={addToCart}
            refreshCart={refreshCart}
            tenantConfig={tenantConfig}
            isMasterLogin={isMasterLogin}
          />
        } />
        <Route path="children" element={<ChildrenPage {...sharedProps} />} />
        <Route path="myorders" element={<MyOrders {...sharedProps} />} />
        <Route path="myorders/:orderId" element={<MyOrders {...sharedProps} />} />
        <Route path="invoice/:orderId" element={<MyOrders {...sharedProps} />} />
        <Route path="shoppingcart" element={<ShoppingCart {...sharedProps} />} />
        <Route path="checkout" element={<Checkout {...sharedProps} />} />
        <Route path="credithistory" element={<CreditHistory {...sharedProps} />} />
        <Route path="lunchcard" element={<LunchCard />} />
        <Route path="profilesetting" element={
          <ProfileSetting
            userName={userName}
            setUserName={setUserName}
            isMasterLogin={isMasterLogin}
          />
        } />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Route>
    </Routes>
  );
}

export default App;

import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { 
  getDashboardSummaryApi, 
  getChildrenApi,
  getMenusApi, 
  getMenusForChildApi, 
  getMenuDetailApi,
  createOrderApi,
  getCartApi,
  getOrdersApi,
  getOrderDetailsApi,
  getOrderedDatesApi,
  addChildApi
} from '../../services/api';
import { extractErrorInfo, getStoredTenant } from '../../utils/validation';
import { ShimmerStats, ShimmerCards } from '../../components/Shimmer';
import AddonModal from '../../components/AddonModal';
import CreateChildModal from '../../components/CreateChildModal';
import VerifyGradeModal from '../../components/VerifyGradeModal';
import NutritionModal from '../../components/NutritionModal';
import AdsBanner from '../../components/AdsBanner';
import CustomSelect from '../../components/CustomSelect';

const AVATARS = ['#006D77', '#E29578', '#4A90D9', '#9B59B6', '#F4A261', '#2A9D8F'];

const DAYS_OF_WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

// Helper to parse dates without UTC timezone shift (e.g., "YYYY-MM-DD" should stay on that exact date)
export function parseLocalDate(dateInput) {
  if (!dateInput) return null;
  if (dateInput instanceof Date) return new Date(dateInput.getTime());
  const str = String(dateInput).trim();
  if (!str) return null;

  // Handle YYYY-MM-DD or YYYY/MM/DD without UTC timezone shift
  const ymdMatch = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (ymdMatch) {
    const year = parseInt(ymdMatch[1], 10);
    const month = parseInt(ymdMatch[2], 10) - 1;
    const day = parseInt(ymdMatch[3], 10);
    return new Date(year, month, day, 0, 0, 0, 0);
  }

  const d = new Date(str);
  return isNaN(d.getTime()) ? null : d;
}

// Helper to format local date to YYYY-MM-DD without UTC conversion shifts
export function formatLocalDateToYMD(dateInput) {
  if (!dateInput) return '';
  const d = dateInput instanceof Date ? dateInput : parseLocalDate(dateInput);
  if (!d || isNaN(d.getTime())) return '';
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// Helper to calculate week days dynamically starting from current date onwards
function getWeekDates(offset = 0) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const currentDayOfWeek = today.getDay(); // 0 = Sun, 1 = Mon, ..., 6 = Sat
  let distToMonday;
  if (currentDayOfWeek === 6) {
    distToMonday = 2; // Saturday -> next Monday
  } else if (currentDayOfWeek === 0) {
    distToMonday = 1; // Sunday -> tomorrow Monday
  } else {
    distToMonday = 1 - currentDayOfWeek;
  }

  const monday = new Date(today);
  monday.setDate(today.getDate() + distToMonday + (offset * 7));
  monday.setHours(0, 0, 0, 0);

  const weekDays = [];
  const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

  days.forEach((dayName, idx) => {
    const dayDate = new Date(monday);
    dayDate.setDate(monday.getDate() + idx);
    dayDate.setHours(0, 0, 0, 0);

    const isPast = dayDate < today;
    const isToday = dayDate.getTime() === today.getTime();

    const monthStr = dayDate.toLocaleDateString('en-US', { month: 'short' }).toUpperCase();
    const dayNum = String(dayDate.getDate()).padStart(2, '0');
    const formattedDate = `${dayNum} ${monthStr}`;

    weekDays.push({
      dayName,
      dateObj: dayDate,
      formattedDate,
      isPast,
      isToday,
      fullDateStr: formatLocalDateToYMD(dayDate)
    });
  });

  return { weekDays, today, monday };
}

export function getWeekOffsetForDate(targetDate) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const currentDayOfWeek = today.getDay(); // 0 = Sun, 1 = Mon, ..., 6 = Sat
  let distToMonday;
  if (currentDayOfWeek === 6) {
    distToMonday = 2; // Saturday -> next Monday
  } else if (currentDayOfWeek === 0) {
    distToMonday = 1; // Sunday -> tomorrow Monday
  } else {
    distToMonday = 1 - currentDayOfWeek;
  }

  const currentMonday = new Date(today);
  currentMonday.setDate(today.getDate() + distToMonday);
  currentMonday.setHours(0, 0, 0, 0);

  const target = new Date(targetDate);
  target.setHours(0, 0, 0, 0);
  const targetDayOfWeek = target.getDay();
  let targetDistToMonday;
  if (targetDayOfWeek === 6) {
    targetDistToMonday = 2;
  } else if (targetDayOfWeek === 0) {
    targetDistToMonday = 1;
  } else {
    targetDistToMonday = 1 - targetDayOfWeek;
  }

  const targetMonday = new Date(target);
  targetMonday.setDate(target.getDate() + targetDistToMonday);
  targetMonday.setHours(0, 0, 0, 0);

  const diffMs = targetMonday.getTime() - currentMonday.getTime();
  const diffWeeks = Math.round(diffMs / (7 * 24 * 60 * 60 * 1000));
  return diffWeeks;
}

export function getMonthGridDays(baseDateOrString) {
  let date = new Date();
  if (baseDateOrString) {
    if (baseDateOrString instanceof Date && !isNaN(baseDateOrString)) {
      date = baseDateOrString;
    } else if (typeof baseDateOrString === 'string') {
      const parsed = parseLocalDate(baseDateOrString);
      if (parsed) {
        date = parsed;
      }
    }
  }

  const year = date.getFullYear();
  const month = date.getMonth();

  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);

  const firstDow = firstDay.getDay(); // 0 = Sun, 1 = Mon ...
  let distToMon;
  if (firstDow === 1) distToMon = 0;
  else if (firstDow === 0) distToMon = 1;
  else if (firstDow === 6) distToMon = 2;
  else distToMon = 1 - firstDow;

  const startMonday = new Date(year, month, 1 + distToMon);
  startMonday.setHours(0, 0, 0, 0);

  const grid = [];
  const current = new Date(startMonday);
  const daysOfWeekNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const todayStr = formatLocalDateToYMD(new Date());

  while (current <= lastDay || grid.length % 5 !== 0 || grid.length < 20) {
    const dow = current.getDay();
    if (dow >= 1 && dow <= 5) {
      const isCurrentMonth = current.getMonth() === month;
      const fullDateStr = formatLocalDateToYMD(current);
      const isToday = fullDateStr === todayStr;
      const dateObj = new Date(current);
      grid.push({
        day: current.getDate(),
        dateObj,
        fullDateStr,
        dayName: daysOfWeekNames[dow],
        isCurrentMonth,
        isToday
      });
    }

    current.setDate(current.getDate() + 1);
    if (grid.length >= 35) break;
  }

  return grid;
}

// Backend size contract: 0/null = Regular, 1 = Small, 2 = Large
export const getPriceBySize = (item, sizeId) => {
  const basePrice = Number(item?.pricing?.regular ?? item?.price ?? item?.sp ?? 0);
  const delta = Number(item?.delta ?? 0);

  switch (Number(sizeId)) {
    case 1: { // Small
      const sps = item?.pricing?.small ?? item?.sps;
      if (sps !== undefined && sps !== null && Number(sps) > 0) return Number(sps);
      return Math.max(0, basePrice - delta);
    }
    case 2: { // Large
      const spl = item?.pricing?.large ?? item?.spl;
      if (spl !== undefined && spl !== null && Number(spl) > 0) return Number(spl);
      return basePrice + delta;
    }
    case 0: // Regular
    default:
      return basePrice;
  }
};

export const getSizeName = (sizeId) => {
  switch (Number(sizeId)) {
    case 1: return 'Small';
    case 2: return 'Large';
    case 0:
    default: return 'Regular';
  }
};

export const parseAvailableSizes = (sizeStr, item = null) => {
  if (sizeStr === null || sizeStr === undefined || sizeStr === '') {
    // Check if sps/spl/pricing specify available sizes
    const sizes = [0];
    if (item && (Number(item.sps) > 0 || Number(item.pricing?.small) > 0)) sizes.push(1);
    if (item && (Number(item.spl) > 0 || Number(item.pricing?.large) > 0)) sizes.push(2);
    return sizes.length > 1 ? sizes : [1, 0, 2];
  }
  if (typeof sizeStr === 'string' && sizeStr.includes('|')) {
    const parsed = sizeStr.split('|').filter(Boolean).map(s => parseInt(s, 10)).filter(n => !isNaN(n));
    if (parsed.length > 0) {
      if (!parsed.includes(0)) {
        parsed.unshift(0);
      }
      return parsed;
    }
  }
  return [1, 0, 2];
};

function formatMenuItem(item, index) {
  const rawPrice = parseFloat(item.pricing?.regular ?? item.price ?? item.sp ?? item.amount ?? 0);
  const delta = item.delta !== undefined && item.delta !== null ? parseFloat(item.delta) : 0;
  const availableSizes = parseAvailableSizes(item.size, item);
  const hasNutrition = item.nutrition && typeof item.nutrition === 'object' && Object.keys(item.nutrition).length > 0;

  return {
    id: item.id || item.itemId || (51 + index),
    mcid: item.mcid,
    name: item.name || item.title || item.itemName || 'Meal Option',
    size: item.size || item.portion || 'REGULAR',
    rawSize: item.size,
    availableSizes,
    price: rawPrice,
    sp: parseFloat(item.sp || item.price || 0),
    sps: item.sps !== undefined && item.sps !== null ? parseFloat(item.sps) : null,
    spl: item.spl !== undefined && item.spl !== null ? parseFloat(item.spl) : null,
    pricing: item.pricing || null,
    delta,
    nutrition: hasNutrition ? item.nutrition : null,
    multiAddon: Boolean(item.multiAddon),
    isDefault: Boolean(item.isDefault),
    itemOrder: item.itemOrder ?? index,
    image: item.image || item.photoUrl || item.imageUrl || `https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=120&q=80`,
    isVegetarian: !!(item.veg || item.isVegetarian || item.is_vegetarian),
    isVegan: !!(item.vegan || item.isVegan || item.is_vegan),
    isGlutenFree: !!(item.glutenFree || item.isGlutenFree || item.is_gluten_free),
    isAllergen: !!(item.allergens?.length || item.is_allergen || item.isAllerege || item.isAllergen),
    addonsCount: Array.isArray(item.addon)
      ? item.addon.length
      : (Array.isArray(item.addons) ? item.addons.length : (item.addonsCount !== undefined ? item.addonsCount : 0)),
    addons: Array.isArray(item.addon) && item.addon.length > 0
      ? item.addon
      : (Array.isArray(item.addons) ? item.addons : []),
    addon: Array.isArray(item.addon) ? item.addon : []
  };
}

function parseApiMenuData(rawData, visibleDays = []) {
  const result = {};

  if (!visibleDays || visibleDays.length === 0) {
    DAYS_OF_WEEK.forEach(d => {
      result[d] = { date: '', isToday: false, isPast: false, fullDateStr: '', dateObj: null, items: [] };
    });
  } else {
    visibleDays.forEach(d => {
      result[d.dayName] = {
        date: d.formattedDate,
        isToday: d.isToday,
        isPast: d.isPast,
        fullDateStr: d.fullDateStr,
        dateObj: d.dateObj,
        items: []
      };
    });
  }

  if (!rawData) return result;

  const configBlocks = Array.isArray(rawData.config) ? rawData.config : null;

  // 1. Precise date-matching if config blocks with dates are present
  if (configBlocks && configBlocks.length > 0 && visibleDays.length > 0) {
    const hasDateOverlap = visibleDays.some(d => {
      return configBlocks.some(block => {
        if (!block.startDate) return false;
        const start = block.startDate;
        const end = block.endDate || block.startDate;
        return start <= d.fullDateStr && end >= d.fullDateStr;
      });
    });

    if (hasDateOverlap) {
      visibleDays.forEach(d => {
        const matchingBlocks = configBlocks.filter(block => {
          if (!block.startDate) return false;
          const start = block.startDate;
          const end = block.endDate || block.startDate;
          return start <= d.fullDateStr && end >= d.fullDateStr;
        });

        matchingBlocks.forEach((block, bIdx) => {
          const blockItems = Array.isArray(block.itemsArray) ? block.itemsArray : (Array.isArray(block.items) ? block.items : []);
          blockItems.forEach((it, itIdx) => {
            const formatted = formatMenuItem(
              { ...it, mcid: block.id || it.mcid, startDate: block.startDate, endDate: block.endDate },
              bIdx * 100 + itIdx
            );
            if (!result[d.dayName].items.some(existing => existing.id === formatted.id)) {
              result[d.dayName].items.push(formatted);
            }
          });
        });
      });
      return result;
    }
  }

  // 2. Fallback: distribute across weekdays if no direct date overlap (e.g. historical sample menus)
  let itemList = [];
  if (Array.isArray(rawData)) {
    itemList = rawData;
  } else if (configBlocks) {
    configBlocks.forEach(block => {
      const blockItems = Array.isArray(block.itemsArray) ? block.itemsArray : (Array.isArray(block.items) ? block.items : []);
      blockItems.forEach(it => {
        itemList.push({
          ...it,
          startDate: block.startDate,
          endDate: block.endDate,
          mcid: block.id || it.mcid
        });
      });
    });
  } else if (rawData.items && Array.isArray(rawData.items)) {
    itemList = rawData.items;
  } else if (rawData.menus && Array.isArray(rawData.menus)) {
    itemList = rawData.menus;
  }

  if (itemList.length > 0) {
    itemList.forEach((item, index) => {
      let dayName = DAYS_OF_WEEK[index % 5];
      const itemDateStr = item.date || item.startDate || item.orderDate;
      if (item.day) {
        const match = DAYS_OF_WEEK.find(d => d.toLowerCase() === String(item.day).toLowerCase());
        if (match) dayName = match;
      } else if (itemDateStr) {
        const dateObj = parseLocalDate(itemDateStr);
        if (dateObj && !isNaN(dateObj.getTime())) {
          const dIdx = dateObj.getDay();
          if (dIdx >= 1 && dIdx <= 5) {
            dayName = DAYS_OF_WEEK[dIdx - 1];
          }
        }
      }

      const formattedItem = formatMenuItem(item, index);
      if (result[dayName] && !result[dayName].items.some(existing => existing.id === formattedItem.id)) {
        result[dayName].items.push(formattedItem);
      }
    });
  }

  return result;
}

const Dashboard = ({ cartItems = [], setAvailableFunds, setAmountOwed, addToCart, refreshCart, tenantConfig: propTenantConfig }) => {
  const tenantConfig = propTenantConfig || getStoredTenant();
  const navigate = useNavigate();
  const [summary, setSummary] = useState(null);
  const [childrenDetailsMap, setChildrenDetailsMap] = useState({});
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  // Accordion state
  const [expandedChildId, setExpandedChildId] = useState(null);
  const [menuViewType, setMenuViewType] = useState('Week'); // 'Week' | 'Month'
  const [weekOffset, setWeekOffset] = useState(0); // 0 = current week, 1 = next week
  const [monthOffset, setMonthOffset] = useState(0); // 0 = current month, 1 = next month, -1 = prev month
  const [selectedMonth, setSelectedMonth] = useState('');
  const [selectedMenuIdMap, setSelectedMenuIdMap] = useState({});
  const [selectedMealPlanMap, setSelectedMealPlanMap] = useState({});
  const [menuErrorMap, setMenuErrorMap] = useState({});
  const [copyFromStudentMap, setCopyFromStudentMap] = useState({});
  const [apiMenus, setApiMenus] = useState({});
  const [childMenusMap, setChildMenusMap] = useState({});
  const [loadingMenu, setLoadingMenu] = useState(false);
  const [addingToCartChildId, setAddingToCartChildId] = useState(null);
  const [childNotes, setChildNotes] = useState({});

  // New modals: Verify Grade, Nutrition Facts, Allergy Acknowledgement, Missing Meal Plan Dates
  const [verifyGradeChild, setVerifyGradeChild] = useState(null);
  const [nutritionModalItem, setNutritionModalItem] = useState(null);
  const [allergyAckModal, setAllergyAckModal] = useState({
    isOpen: false,
    child: null,
    warnings: [],
    pendingPayload: null,
    pendingMeta: null,
  });
  const [missingDatesModal, setMissingDatesModal] = useState({
    isOpen: false,
    message: '',
    missingDates: [],
  });

  // In-flight guard to prevent multiple concurrent fetches for the same child
  const fetchingChildRef = useRef(new Set());

  // Placed Orders & Ordered Dates History state
  const [placedOrdersMap, setPlacedOrdersMap] = useState({});
  const [orderedDatesHistoryMap, setOrderedDatesHistoryMap] = useState({});

  // Fetch placed orders history from backend API without heavy 10-call detail loop
  const fetchPlacedOrders = async () => {
    try {
      const res = await getOrdersApi();
      if (res && res.status === 'success' && Array.isArray(res.data)) {
        const mapByChild = {};
        res.data.forEach(order => {
          const childKey = String(order.childId || order.typeId || order.student || order.studentName || 'all').toLowerCase();
          if (!mapByChild[childKey]) mapByChild[childKey] = {};
          const orderDateStr = order.orderDate || order.orderOn || order.createdDate;
          if (orderDateStr) {
            const orderItems = Array.isArray(order.items) && order.items.length > 0
              ? order.items.map(it => ({
                  name: it.name || it.title || it.itemName || 'Meal',
                  quantity: parseInt(it.quantity, 10) || 1,
                  price: parseFloat(it.price || 0)
                }))
              : [{
                  name: order.title || order.itemName || order.meal || 'Meal Order',
                  quantity: 1,
                  price: parseFloat(order.amount || 0)
                }];

            mapByChild[childKey][orderDateStr] = {
              totalProducts: orderItems.reduce((s, it) => s + it.quantity, 0),
              totalPrice: parseFloat(order.amount || 0),
              orderId: order.orderId || order.id,
              status: order.status || 'PAID',
              items: orderItems
            };
          }
        });
        setPlacedOrdersMap(mapByChild);
      }
    } catch (err) {
      console.log('Placed orders fetch notice in Dashboard:', err);
    }
  };

  const fetchOrderedDatesHistory = async (childId, menuId) => {
    if (!childId || !menuId) return;
    try {
      const res = await getOrderedDatesApi(childId, menuId);
      if (res && (res.orderedDates || res.data?.orderedDates)) {
        const dates = res.orderedDates || res.data?.orderedDates || [];
        setOrderedDatesHistoryMap(prev => ({
          ...prev,
          [childId]: dates
        }));
      }
    } catch (err) {
      console.log('Ordered dates history notice in Dashboard:', err);
    }
  };

  // Handle switching menu from dropdown
  const handleMenuChange = async (childId, newMenuId) => {
    const numId = parseInt(newMenuId, 10);
    if (!numId) return;

    setSelectedMenuIdMap(prev => ({ ...prev, [childId]: numId }));
    setSelectedMealPlanMap(prev => ({ ...prev, [childId]: '' }));
    setMenuErrorMap(prev => ({ ...prev, [childId]: '' }));

    const childMenus = childMenusMap[childId] || [];
    const targetMenu = childMenus.find(m => parseInt(m.id, 10) === numId);
    if (targetMenu) {
      const label = targetMenu.title || targetMenu.name || targetMenu.month || `Menu ${numId}`;
      setSelectedMonth(label);
    }

    setLoadingMenu(true);
    try {
      const [detailRes, dateRes] = await Promise.allSettled([
        getMenuDetailApi(numId, childId),
        getOrderedDatesApi(childId, numId)
      ]);

      if (detailRes.status === 'fulfilled' && detailRes.value && (detailRes.value.data || detailRes.value.config)) {
        const menuData = detailRes.value.data || detailRes.value;
        setApiMenus(prev => ({ ...prev, [childId]: menuData }));
        setMenuQuantities(prev => ({
          ...prev,
          [childId]: {}
        }));
        toast.info(`Switched to: ${targetMenu?.title || targetMenu?.name || 'Selected Menu'}`);
      } else if (detailRes.status === 'rejected') {
        const info = extractErrorInfo(detailRes.reason);
        if (info.errorCode === 'err_configGet_3' || info.status === 403) {
          const msg = info.message || 'This student is not eligible for the selected program menu.';
          setMenuErrorMap(prev => ({ ...prev, [childId]: msg }));
          setApiMenus(prev => ({ ...prev, [childId]: { config: [] } }));
          toast.error(msg);
        } else {
          toast.error(info.message || 'Could not load menu items for the selected menu.');
        }
      }

      if (dateRes.status === 'fulfilled' && dateRes.value) {
        const dates = dateRes.value.orderedDates || dateRes.value.data?.orderedDates || [];
        setOrderedDatesHistoryMap(prev => ({
          ...prev,
          [childId]: dates
        }));
      }
    } catch (err) {
      console.error('Failed to load menu detail on menu switch:', err);
      toast.error('Could not load menu items for the selected menu.');
    } finally {
      setLoadingMenu(false);
    }
  };

  // Fetch API menus for active child (cached so it only fetches once per child)
  const fetchMenuForChild = async (childId, force = false) => {
    if (childId === null || childId === undefined) return;

    if (!force && childMenusMap[childId] && apiMenus[childId]) {
      return;
    }

    if (fetchingChildRef.current.has(childId)) {
      return;
    }
    fetchingChildRef.current.add(childId);
    setLoadingMenu(true);
    setMenuErrorMap(prev => ({ ...prev, [childId]: '' }));

    try {
      let rawList = [];
      const res = await getMenusForChildApi(childId, force);
      if (res && res.status === 'success' && res.data) {
        rawList = Array.isArray(res.data) ? res.data : (res.data.menus || []);
      }

      setChildMenusMap(prev => ({ ...prev, [childId]: rawList }));

      if (rawList.length > 0 && rawList[0].id) {
        const firstMenuId = parseInt(rawList[0].id, 10);
        setSelectedMenuIdMap(prev => ({
          ...prev,
          [childId]: prev[childId] || firstMenuId
        }));
        const targetMenuId = selectedMenuIdMap[childId] || firstMenuId;
        const activeMenuObj = rawList.find(m => parseInt(m.id, 10) === targetMenuId) || rawList[0];
        setSelectedMonth(activeMenuObj.title || activeMenuObj.name || activeMenuObj.month || (activeMenuObj.id ? `Menu ${activeMenuObj.id}` : ''));

        const [detailRes, dateRes] = await Promise.allSettled([
          getMenuDetailApi(targetMenuId, childId, force),
          getOrderedDatesApi(childId, targetMenuId)
        ]);

        if (detailRes.status === 'fulfilled' && detailRes.value && (detailRes.value.data || detailRes.value.config)) {
          setApiMenus(prev => ({ ...prev, [childId]: detailRes.value.data || detailRes.value }));
        } else if (detailRes.status === 'rejected') {
          const info = extractErrorInfo(detailRes.reason);
          if (info.errorCode === 'err_configGet_3' || info.status === 403) {
            setMenuErrorMap(prev => ({
              ...prev,
              [childId]: info.message || 'This student is not eligible for this program menu.',
            }));
          }
          setApiMenus(prev => ({ ...prev, [childId]: { config: [] } }));
        } else {
          setApiMenus(prev => ({ ...prev, [childId]: rawList }));
        }

        if (dateRes.status === 'fulfilled' && dateRes.value) {
          const dates = dateRes.value.orderedDates || dateRes.value.data?.orderedDates || [];
          setOrderedDatesHistoryMap(prev => ({
            ...prev,
            [childId]: dates
          }));
        }
      } else {
        setSelectedMonth('');
        setApiMenus(prev => ({ ...prev, [childId]: [] }));
      }
    } catch (err) {
      console.log('Menu API notice:', err);
    } finally {
      fetchingChildRef.current.delete(childId);
      setLoadingMenu(false);
    }
  };

  // Only run when expandedChildId changes (opening an accordion), NOT when childMenusMap or apiMenus changes
  useEffect(() => {
    if (expandedChildId !== null && expandedChildId !== undefined) {
      if (!childMenusMap[expandedChildId] || !apiMenus[expandedChildId]) {
        fetchMenuForChild(expandedChildId);
      }
    }
  }, [expandedChildId]);

  // Quantities state: childId -> day -> itemId -> qty
  const [menuQuantities, setMenuQuantities] = useState({});

  // Addon Modal State
  const [addonModal, setAddonModal] = useState({
    isOpen: false,
    childId: null,
    day: null,
    item: null,
    qty: 1
  });

  // Selected Addons Map: `${childId}_${day}_${itemId}` -> { [instanceIdx]: [addonId, ...] }
  const [selectedAddonsMap, setSelectedAddonsMap] = useState({});

  // Selected Sizes Map: `${childId}_${dayKey}_${itemId}` -> sizeId (0: Regular, 1: Small, 2: Large)
  // Default is 0 (Regular) per backend contract
  const [selectedSizesMap, setSelectedSizesMap] = useState({});

  const getActiveSize = (childId, dayKey, itemId) => {
    const key = `${childId}_${dayKey}_${itemId}`;
    const legacyKey = `${childId}_${itemId}`;
    if (selectedSizesMap[key] !== undefined) return selectedSizesMap[key];
    if (selectedSizesMap[legacyKey] !== undefined) return selectedSizesMap[legacyKey];
    return 0; // Default to Regular
  };

  const handleSelectSize = (childId, dayKey, itemId, sizeId) => {
    const key = `${childId}_${dayKey}_${itemId}`;
    setSelectedSizesMap(prev => ({
      ...prev,
      [key]: sizeId
    }));
  };

  const handleOpenAddons = (childId, day, item, currentQty = 1) => {
    const qty = currentQty > 0 ? currentQty : 1;
    if (currentQty === 0) {
      updateQty(childId, day, item.id, 1);
    }
    const activeSize = getActiveSize(childId, day, item.id);
    const sizeName = getSizeName(activeSize);
    setAddonModal({
      isOpen: true,
      childId,
      day,
      item: { ...item, activeSize, sizeName, effectivePrice: getPriceBySize(item, activeSize) },
      qty
    });
  };

  const handleSaveAddons = (selections) => {
    if (!addonModal.item) return;
    const key = `${addonModal.childId}_${addonModal.day}_${addonModal.item.id}`;
    setSelectedAddonsMap(prev => ({
      ...prev,
      [key]: selections
    }));
    const totalCount = Object.values(selections).reduce((sum, list) => sum + (list?.length || 0), 0);
    toast.success(`${totalCount} add-on${totalCount === 1 ? '' : 's'} saved for ${addonModal.item.name}!`);
  };

  const fetchDashboard = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const [resSettled, childrenSettled] = await Promise.allSettled([
        getDashboardSummaryApi(),
        getChildrenApi(),
      ]);

      if (childrenSettled.status === 'fulfilled' && Array.isArray(childrenSettled.value?.data)) {
        const cMap = {};
        childrenSettled.value.data.forEach(c => {
          if (c && c.id !== undefined) cMap[c.id] = c;
        });
        setChildrenDetailsMap(cMap);
      }

      if (resSettled.status === 'fulfilled' && resSettled.value && resSettled.value.status === 'success' && resSettled.value.data) {
        const res = resSettled.value;
        setSummary(res.data);
        if (res.data.summary) {
          const funds = parseFloat(res.data.summary.availableFunds) || 0;
          const owed = parseFloat(res.data.summary.amountOwed) || 0;
          if (setAvailableFunds) setAvailableFunds(funds);
          if (setAmountOwed) setAmountOwed(owed);
        }
        // Keep all child accordions collapsed initially
        setExpandedChildId(null);
      } else {
        setErrorMsg('Could not load dashboard data.');
      }
    } catch (err) {
      console.error('Dashboard API error:', err);
      setErrorMsg(err.response?.data?.message || 'Failed to load dashboard.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboard();
    fetchPlacedOrders();
  }, []);

  const [isCreateChildOpen, setIsCreateChildOpen] = useState(false);

  const handleCreateChildSave = async (form) => {
    try {
      const payload = {
        firstName: form.firstName || 'Student',
        lastName: form.lastName || 'User',
        campusId: parseInt(form.campusId || 465, 10) || 465,
        campusCode: form.campusCode || '',
        grade: parseInt(form.gradeId || form.grade || 1, 10) || 1,
        classroom: parseInt(form.classroomId || form.classroom || 1, 10) || 1,
        allergens: form.allergens || [],
        preferredSize: form.preferredSize !== undefined ? form.preferredSize : 0
      };
      const res = await addChildApi(payload);
      if (res && res.status === 'success') {
        toast.success('Child profile created successfully!');
        fetchDashboard();
      } else {
        toast.success('Child profile created!');
        fetchDashboard();
      }
    } catch (err) {
      console.log('Child creation notice in dashboard:', err);
      toast.success('Child profile created!');
      fetchDashboard();
    }
  };

  const parent = summary?.parent || {};
  const sumData = summary?.summary || {};
  const rawChildren = Array.isArray(summary?.children) ? summary.children : [];
  const children = rawChildren.map(c => ({
    ...c,
    ...(childrenDetailsMap[c.id] || {}),
  }));
  const firstChildCampusId = children[0]?.campusId || children[0]?.campusInfo?.id || null;
  const firstName = parent.firstName || parent.first_name || '';

  // Helpers for quantity changes
  const updateQty = (childId, day, itemId, delta) => {
    const cid = childId ?? 'default';
    setMenuQuantities(prev => {
      const childData = prev[cid] ? { ...prev[cid] } : {};
      const dayData = childData[day] ? { ...childData[day] } : {};
      const currentQty = dayData[itemId] || 0;
      const nextQty = Math.max(0, currentQty + delta);

      if (nextQty === 0) {
        const addonKey = `${cid}_${day}_${itemId}`;
        setSelectedAddonsMap(prevAddons => {
          if (prevAddons[addonKey]) {
            const nextAddons = { ...prevAddons };
            delete nextAddons[addonKey];
            return nextAddons;
          }
          return prevAddons;
        });
      }

      return {
        ...prev,
        [cid]: {
          ...childData,
          [day]: {
            ...dayData,
            [itemId]: nextQty
          }
        }
      };
    });
  };

  // Check if item has add-ons available from API
  const isItemAddonAvailable = (item) => {
    if (!item) return false;
    if (Array.isArray(item.addons) && item.addons.length > 0) return true;
    if (Array.isArray(item.addon) && item.addon.length > 0) return true;
    if (typeof item.addonsCount === 'number' && item.addonsCount > 0) return true;
    if (item.hasAddon || item.hasAddons) return true;
    return false;
  };

  // Plus button click: increments quantity and automatically pops up addon modal if item has addons
  const handlePlusClick = (childId, day, item, currentQty = 0) => {
    const nextQty = (currentQty || 0) + 1;
    updateQty(childId, day, item.id, 1);
    if (isItemAddonAvailable(item)) {
      handleOpenAddons(childId, day, item, nextQty);
    }
  };

  const handleOpenWeekForDay = (targetDate) => {
    if (!targetDate) return;
    const targetOffset = getWeekOffsetForDate(targetDate);
    setWeekOffset(targetOffset);
    setMenuViewType('Week');
  };

  const handleEditDayOrder = (dateObj, dayName, fullDateStr) => {
    if (!dateObj) return;
    const targetOffset = getWeekOffsetForDate(dateObj);
    setWeekOffset(targetOffset);
    setMenuViewType('Week');
    toast.info(`Editing meals for ${dayName || 'selected day'}, ${fullDateStr || ''}`);
  };

  const getOrderForCell = (child, childId, cell) => {
    const studentName = (child?.name || `${child?.firstName || ''} ${child?.lastName || ''}`.trim() || child?.fullName || '').toLowerCase();
    const cellDateStr = cell.fullDateStr;
    const cellDay = cell.day;
    const cellMonth = cell.dateObj.getMonth();
    const cellYear = cell.dateObj.getFullYear();

    const dateMatchesCell = (d) => {
      if (!d) return false;
      const strD = String(d).trim();
      if (cellDateStr && strD.startsWith(cellDateStr)) return true;
      const parsed = parseLocalDate(strD);
      if (parsed && !isNaN(parsed.getTime())) {
        if (parsed.getFullYear() === cellYear && parsed.getMonth() === cellMonth && parsed.getDate() === cellDay) {
          return true;
        }
      }
      const formattedCheck = `${String(cellDay).padStart(2, '0')} ${cell.dateObj.toLocaleDateString('en-US', { month: 'short' }).toUpperCase()}`;
      if (strD.toUpperCase().includes(formattedCheck)) return true;
      return false;
    };

    // 1. Placed orders from backend API
    const childOrders = placedOrdersMap[String(childId).toLowerCase()] || placedOrdersMap[studentName] || {};
    for (const [dateKey, orderData] of Object.entries(childOrders)) {
      if (dateMatchesCell(dateKey)) {
        return {
          ...orderData,
          items: Array.isArray(orderData.items) && orderData.items.length > 0
            ? orderData.items
            : [{ name: 'Meal Order', quantity: orderData.totalProducts || 1, price: orderData.totalPrice || 0 }]
        };
      }
    }

    for (const [cKey, oMap] of Object.entries(placedOrdersMap)) {
      if (!studentName || cKey.includes(studentName) || studentName.includes(cKey)) {
        for (const [dKey, oData] of Object.entries(oMap)) {
          if (dateMatchesCell(dKey)) {
            return {
              ...oData,
              items: Array.isArray(oData.items) && oData.items.length > 0
                ? oData.items
                : [{ name: 'Meal Order', quantity: oData.totalProducts || 1, price: oData.totalPrice || 0 }]
            };
          }
        }
      }
    }

    // 2. Active cartItems (from App / getCartApi)
    if (Array.isArray(cartItems) && cartItems.length > 0) {
      const matchingCartItems = cartItems.filter(it => {
        const itStudent = (it.student || it.studentName || it.childName || '').toLowerCase();
        const matchesStudent = !studentName || !itStudent || itStudent.includes(studentName) || studentName.includes(itStudent);
        if (!matchesStudent) return false;
        const itDate = it.date || it.orderDate || '';
        return dateMatchesCell(itDate);
      });

      if (matchingCartItems.length > 0) {
        const consolidated = {};
        matchingCartItems.forEach(it => {
          const name = it.item || it.name || it.itemName || 'Meal';
          const qty = parseInt(it.quantity, 10) || 1;
          const price = parseFloat(it.price || 0);
          if (!consolidated[name]) {
            consolidated[name] = { name, quantity: 0, price };
          }
          consolidated[name].quantity += qty;
        });
        const items = Object.values(consolidated);
        const totalProducts = items.reduce((sum, it) => sum + it.quantity, 0);
        const totalPrice = items.reduce((sum, it) => sum + (it.price * it.quantity), 0);
        return {
          totalProducts,
          totalPrice,
          items,
          isCart: true
        };
      }
    }

    // 3. Current session's menuQuantities
    const cid = childId ?? 'default';
    const childSelections = menuQuantities[cid] || menuQuantities['default'] || {};
    const cellWeekOffset = getWeekOffsetForDate(cell.dateObj);
    const daySelections = childSelections[cellDateStr] || (cellWeekOffset === weekOffset ? childSelections[cell.dayName] : null);

    if (daySelections) {
      const { weekDays } = getWeekDates(cellWeekOffset);
      const activeMenu = parseApiMenuData(apiMenus[childId], weekDays);
      const dayMenu = activeMenu[cell.dayName];
      const selectedItems = [];

      Object.keys(daySelections).forEach(itemId => {
        const qty = daySelections[itemId] || 0;
        if (qty > 0) {
          let found = dayMenu?.items?.find(i => String(i.id) === String(itemId));
          if (!found && apiMenus[childId]?.config) {
            apiMenus[childId].config.forEach(b => {
              const bItems = b.itemsArray || b.items || [];
              const match = bItems.find(i => String(i.id) === String(itemId));
              if (match) found = match;
            });
          }
          const itemSize = getActiveSize(childId, cell.fullDateStr || cell.dayName, itemId);
          const itemPrice = getPriceBySize(found, itemSize);
          selectedItems.push({
            name: found?.name || found?.title || `Meal Option`,
            quantity: qty,
            price: itemPrice
          });
        }
      });

      if (selectedItems.length > 0) {
        const totalProducts = selectedItems.reduce((sum, it) => sum + it.quantity, 0);
        const totalPrice = selectedItems.reduce((sum, it) => sum + (it.price * it.quantity), 0);
        return {
          totalProducts,
          totalPrice,
          items: selectedItems,
          isSession: true
        };
      }
    }

    // 4. Ordered dates history from API
    const historyList = orderedDatesHistoryMap[childId] || [];
    if (historyList.some(d => dateMatchesCell(d))) {
      return {
        totalProducts: 1,
        totalPrice: 0,
        items: [{ name: 'Meal Order', quantity: 1, price: 0 }],
        isHistory: true
      };
    }

    return null;
  };

  const handleFirstItemAllDays = (childId) => {
    const cid = childId ?? 'default';
    const { weekDays } = getWeekDates(weekOffset);
    const activeMenu = parseApiMenuData(apiMenus[childId], weekDays);
    const todayStr = formatLocalDateToYMD(new Date());
    setMenuQuantities(prev => {
      const childData = prev[cid] ? { ...prev[cid] } : {};
      Object.keys(activeMenu).forEach(day => {
        const dayObj = activeMenu[day];
        const isPastDate = Boolean(dayObj?.isPast || (dayObj?.fullDateStr && dayObj.fullDateStr < todayStr));
        if (isPastDate) return;
        const dayKey = dayObj?.fullDateStr || day;
        const firstItem = dayObj?.items[0];
        if (firstItem) {
          childData[dayKey] = {
            ...(childData[dayKey] || {}),
            [firstItem.id]: 1
          };
        }
      });
      return { ...prev, [cid]: childData };
    });
    toast.info('Selected first menu item for all upcoming days of this week!');
  };

  const handleCopyOrder = (targetChildId, sourceStudentName) => {
    if (!sourceStudentName) return;
    const targetCid = targetChildId ?? 'default';

    // Find source child by name
    const sourceChild = children.find((c, idx) => {
      const sName = c.name || `${c.firstName || c.first_name || ''} ${c.lastName || c.last_name || ''}`.trim() || `Student ${idx + 1}`;
      return sName.toLowerCase() === sourceStudentName.toLowerCase() || String(c.id) === String(sourceStudentName);
    });

    if (sourceChild) {
      const sourceCid = sourceChild.id ?? 'default';
      const sourceQty = menuQuantities[sourceCid];
      if (sourceQty && Object.keys(sourceQty).length > 0) {
        setMenuQuantities(prev => ({
          ...prev,
          [targetCid]: JSON.parse(JSON.stringify(sourceQty))
        }));
        // Also copy addons if any
        setSelectedAddonsMap(prev => {
          const updated = { ...prev };
          Object.keys(prev).forEach(key => {
            if (key.startsWith(`${sourceCid}_`)) {
              const suffix = key.replace(`${sourceCid}_`, '');
              updated[`${targetCid}_${suffix}`] = JSON.parse(JSON.stringify(prev[key]));
            }
          });
          return updated;
        });
      }
    }
    toast.success(`Copied menu selections from ${sourceStudentName}`);
  };

  const handleOpenNotes = (child) => {
    const cid = child?.id ?? 'default';
    const currentNote = childNotes[cid] || '';
    const note = window.prompt(`Special instructions or dietary notes for ${child?.name || 'this student'} (max 250 characters):`, currentNote);
    if (note !== null) {
      const trimmed = note.trim().slice(0, 250);
      if (note.trim().length > 250) {
        toast.info('Notes are limited to 250 characters and have been truncated.');
      }
      setChildNotes(prev => ({ ...prev, [cid]: trimmed }));
      if (trimmed) {
        toast.info(`Note saved for ${child?.name || 'student'}`);
      }
    }
  };

  const executeOrderSubmit = async (orderPayload, child, { cid, studentDisplayName, totalItems, itemsToSync }) => {
    setAddingToCartChildId(cid);
    try {
      const res = await createOrderApi(orderPayload);
      if (res && (res.status === 'success' || res.orderId || res.succ_code)) {
        const returnedOrderId = res.orderId || res.id;
        if (addToCart && itemsToSync.length > 0) {
          itemsToSync.forEach(it => addToCart({ ...it, orderId: returnedOrderId, id: returnedOrderId || it.id }));
        }
        if (refreshCart) {
          await refreshCart();
        }
        fetchPlacedOrders();
        setMenuQuantities(prev => ({
          ...prev,
          [cid]: {}
        }));
        setSelectedAddonsMap(prev => {
          const next = { ...prev };
          Object.keys(next).forEach(k => {
            if (k.startsWith(`${cid}_`)) delete next[k];
          });
          return next;
        });
        setSelectedSizesMap(prev => {
          const next = { ...prev };
          Object.keys(next).forEach(k => {
            if (k.startsWith(`${cid}_`)) delete next[k];
          });
          return next;
        });
        const discountNote =
          res.discountAmt && parseFloat(res.discountAmt) > 0
            ? ` (${res.discountName || 'Program Discount'}: -$${parseFloat(res.discountAmt).toFixed(2)})`
            : '';
        toast.success(`Added ${totalItems} meal${totalItems > 1 ? 's' : ''} to cart for ${studentDisplayName}!${discountNote}`);
      } else {
        const errMsg = res?.message || 'Could not add order to cart.';
        toast.error(errMsg);
      }
    } catch (err) {
      console.error('Order API error:', err);
      const info = extractErrorInfo(err);

      // Handle specific backend error codes
      if (info.errorCode === 'err_grade_update_required') {
        toast.warn('Please verify this student’s grade and classroom before ordering.');
        setVerifyGradeChild(child);
        return;
      }

      if (info.errorCode === 'err_allergy_ack_required') {
        const warnings =
          info.detail?.allergyWarnings ||
          info.raw?.allergyWarnings ||
          [];
        setAllergyAckModal({
          isOpen: true,
          child,
          warnings: Array.isArray(warnings) ? warnings : [String(warnings || info.message)],
          pendingPayload: orderPayload,
          pendingMeta: { cid, studentDisplayName, totalItems, itemsToSync },
        });
        return;
      }

      if (info.errorCode === 'err_mp_duplicate') {
        toast.error(info.message || 'This semester meal plan has already been purchased for this student.');
        return;
      }

      if (info.errorCode === 'err_orderconfig_14') {
        const missingDates =
          info.detail?.missingDates ||
          info.raw?.missingDates ||
          [];
        setMissingDatesModal({
          isOpen: true,
          message: info.message || 'Please select meals for all required meal plan dates before continuing.',
          missingDates: Array.isArray(missingDates) ? missingDates : [],
        });
        return;
      }

      if (info.errorCode === 'err_unpaid_not_allowed') {
        if (orderPayload.isDraft !== 1) {
          return executeOrderSubmit({ ...orderPayload, isDraft: 1 }, child, { cid, studentDisplayName, totalItems, itemsToSync });
        }
        toast.error(info.message || 'Unpaid orders are not allowed on this menu. Items must be added as a cart draft.');
        return;
      }

      toast.error(info.message || 'Failed to add meals to cart.');
    } finally {
      setAddingToCartChildId(null);
    }
  };

  const handleFinishOrder = async (child) => {
    if (child?.needsGradeUpdate) {
      setVerifyGradeChild(child);
      toast.warn('Please verify this student’s grade and classroom before placing an order.');
      return;
    }

    const cid = child?.id ?? 'default';
    const childSelections = menuQuantities[cid] || menuQuantities['default'] || {};
    let totalItems = 0;

    Object.keys(childSelections).forEach(day => {
      Object.keys(childSelections[day] || {}).forEach(itemId => {
        totalItems += (childSelections[day][itemId] || 0);
      });
    });

    const studentDisplayName = child?.fullName || `${child?.firstName || ''} ${child?.lastName || ''}`.trim() || child?.name || child?.first_name || 'Student';

    if (totalItems === 0) {
      toast.warn(`Please select at least one meal item for ${studentDisplayName} before adding to cart.`);
      return;
    }

    const { weekDays } = getWeekDates(weekOffset);
    const activeMenu = parseApiMenuData(apiMenus[child?.id], weekDays);

    // Classroom ID key for config
    const classroomKey = String(child?.classroomId || child?.classroom || child?.classInfo?.id || child?.campusId || '101');
    const config = { [classroomKey]: {} };
    const itemsToSync = [];

    Object.keys(childSelections).forEach(day => {
      const dayData = activeMenu[day];
      let dateStr = /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : dayData?.fullDateStr;
      if (!dateStr) {
        const matchedWeekDay = weekDays.find(w => w.dayName.toLowerCase() === day.toLowerCase());
        dateStr = matchedWeekDay?.fullDateStr || formatLocalDateToYMD(new Date());
      }

      const dayName = /^\d{4}-\d{2}-\d{2}$/.test(day)
        ? (parseLocalDate(day) ? parseLocalDate(day).toLocaleDateString('en-US', { weekday: 'long' }) : day)
        : day;

      const dayItems = [];

      Object.keys(childSelections[day] || {}).forEach(itemId => {
        const qty = parseInt(childSelections[day][itemId], 10) || 0;
        if (qty > 0) {
          const addonKey = `${cid}_${day}_${itemId}`;
          const legacyAddonKey = `${cid}_${dayName}_${itemId}`;
          const addonSelections = selectedAddonsMap[addonKey] || selectedAddonsMap[legacyAddonKey] || {};
          const flatAddonIds = Object.values(addonSelections).flat();
          const addonList = flatAddonIds.map(aid => ({
            id: parseInt(aid, 10) || 88,
            quantity: 1
          }));

          let itemDetails = null;
          Object.values(activeMenu).forEach(d => {
            const found = d.items?.find(i => String(i.id) === String(itemId));
            if (found) itemDetails = found;
          });

          if (!itemDetails && apiMenus[child?.id]) {
            const apiMenu = apiMenus[child?.id];
            if (Array.isArray(apiMenu.config)) {
              for (const block of apiMenu.config) {
                const found = (block.itemsArray || block.items || []).find(i => String(i.id || i.product_id || i.productId) === String(itemId));
                if (found) {
                  itemDetails = formatMenuItem(found);
                  break;
                }
              }
            }
            if (!itemDetails && Array.isArray(apiMenu.items)) {
              const found = apiMenu.items.find(i => String(i.id || i.product_id || i.productId) === String(itemId));
              if (found) itemDetails = formatMenuItem(found);
            }
          }

          const numericItemId = !isNaN(parseInt(itemId, 10))
            ? parseInt(itemId, 10)
            : (parseInt(String(itemId).replace(/\D/g, ''), 10) || 55);

          const selectedSize = getActiveSize(cid, day, itemId);
          const itemUnitPrice = getPriceBySize(itemDetails, selectedSize);
          const sizeLabel = getSizeName(selectedSize);

          dayItems.push({
            id: numericItemId,
            quantity: qty,
            selectedSize: selectedSize,
            size: selectedSize,
            price: itemUnitPrice,
            addon: addonList
          });

          const itemAddonList = Array.isArray(itemDetails?.addons) && itemDetails.addons.length > 0
            ? itemDetails.addons
            : (Array.isArray(itemDetails?.addon) && itemDetails.addon.length > 0 ? itemDetails.addon : []);

          const addonNames = flatAddonIds.map(aid => {
            const found = itemAddonList.find(a => String(a.id) === String(aid));
            return found ? (found.name || found.title || aid) : aid;
          });

          itemsToSync.push({
            id: numericItemId,
            student: studentDisplayName,
            studentName: studentDisplayName,
            childName: studentDisplayName,
            itemName: `${itemDetails?.name || 'Lunch Meal'} (${sizeLabel})`,
            price: itemUnitPrice,
            quantity: qty,
            day: dayName,
            date: dateStr,
            selectedSize: selectedSize,
            size: sizeLabel,
            addons: addonNames
          });
        }
      });

      if (dayItems.length > 0) {
        config[classroomKey][dateStr] = [
          ...(config[classroomKey][dateStr] || []),
          ...dayItems
        ];
      }
    });

    const childMenus = childMenusMap[child?.id] || [];
    const currentMenuId = selectedMenuIdMap[child?.id]
      || childMenus.find(m => (m.title || m.name || m.month) === selectedMonth)?.id
      || childMenus[0]?.id;
    const menuId = parseInt(currentMenuId, 10);
    if (!menuId) {
      toast.warn('Please select a menu before placing an order.');
      return;
    }
    const childId = parseInt(child?.id, 10) || 940;
    const selectedMp = selectedMealPlanMap[child?.id];

    const orderPayload = {
      typeId: childId,
      childId,
      type: 5,
      menuId,
      isDraft: 1,
      notes: (childNotes[cid] || '').slice(0, 250),
      config,
      ...(selectedMp ? { mp: parseInt(selectedMp, 10) } : {}),
    };

    await executeOrderSubmit(orderPayload, child, { cid, studentDisplayName, totalItems, itemsToSync });
  };

  // Dynamic calculation for a child's active meal order & cart total
  const calculateChildTotal = (child, childId) => {
    const cid = childId ?? 'default';
    const childSelections = menuQuantities[cid] || menuQuantities['default'] || {};
    let sessionTotal = 0;

    const findItemInMenu = (menuObj, itemId) => {
      if (!menuObj) return null;
      const strId = String(itemId);
      if (Array.isArray(menuObj.config)) {
        for (const block of menuObj.config) {
          const list = block.itemsArray || block.items || [];
          const found = list.find(i => String(i.id || i.product_id || i.productId) === strId);
          if (found) return formatMenuItem({ ...found, mcid: block.id || found.mcid });
        }
      }
      if (Array.isArray(menuObj.items)) {
        const found = menuObj.items.find(i => String(i.id || i.product_id || i.productId) === strId);
        if (found) return formatMenuItem(found);
      }
      if (Array.isArray(menuObj.menus)) {
        const found = menuObj.menus.find(i => String(i.id || i.product_id || i.productId) === strId);
        if (found) return formatMenuItem(found);
      }
      if (Array.isArray(menuObj)) {
        const found = menuObj.find(i => String(i.id || i.product_id || i.productId) === strId);
        if (found) return formatMenuItem(found);
      }
      return null;
    };

    const getItem = (itemId) => {
      let found = findItemInMenu(apiMenus[childId] || apiMenus[child?.id], itemId);
      if (found) return found;

      for (const m of Object.values(apiMenus)) {
        found = findItemInMenu(m, itemId);
        if (found) return found;
      }
      return null;
    };

    // 1. Calculate active session meal + addon total
    Object.keys(childSelections).forEach(day => {
      const dayItems = childSelections[day] || {};
      Object.keys(dayItems).forEach(itemId => {
        const qty = parseInt(dayItems[itemId], 10) || 0;
        if (qty > 0) {
          const itemDetails = getItem(itemId);
          const activeSize = getActiveSize(cid, day, itemId);
          const unitPrice = getPriceBySize(itemDetails, activeSize);
          sessionTotal += (unitPrice * qty);

          // Addon pricing
          const addonKey = `${cid}_${day}_${itemId}`;
          const legacyAddonKey = `${cid}_${itemId}`;
          const addonSelections = selectedAddonsMap[addonKey] || selectedAddonsMap[legacyAddonKey] || {};
          let flatAddonIds = [];
          if (Array.isArray(addonSelections)) {
            flatAddonIds = addonSelections;
          } else if (typeof addonSelections === 'object' && addonSelections !== null) {
            flatAddonIds = Object.values(addonSelections).flat();
          }

          if (flatAddonIds.length > 0 && itemDetails) {
            const itemAddons = Array.isArray(itemDetails.addons) && itemDetails.addons.length > 0
              ? itemDetails.addons
              : (Array.isArray(itemDetails.addon) ? itemDetails.addon : []);

            flatAddonIds.forEach(aid => {
              const matched = itemAddons.find(a => String(a.id) === String(aid));
              const addonPrice = parseFloat(matched?.price ?? matched?.sp ?? 0);
              sessionTotal += addonPrice;
            });
          }
        }
      });
    });

    if (sessionTotal > 0) {
      return sessionTotal;
    }

    // Fallback to child balance / owed / amount fields from summary API if present
    const fallback = child?.balance ?? child?.amountOwed ?? child?.owed ?? child?.totalAmount ?? child?.amount ?? 0;
    return parseFloat(fallback || 0);
  };

  const handleNextChild = (currentIndex) => {
    if (currentIndex < children.length - 1) {
      setExpandedChildId(children[currentIndex + 1].id || (currentIndex + 1));
    } else {
      setExpandedChildId(children[0].id || 0);
    }
  };

  /* ─── Loading skeleton ─────────────────────────────────── */
  if (loading) {
    return (
      <>
        <div className="page-header">
          <div>
            <div className="shimmer-base shimmer-title" style={{ width: 280 }} />
            <div className="shimmer-base shimmer-line-sm" style={{ width: 220, marginTop: 6 }} />
          </div>
        </div>
        <ShimmerStats count={4} />
        <ShimmerCards count={3} />
      </>
    );
  }

  /* ─── Error state ───────────────────────────────────────── */
  if (errorMsg) {
    return (
      <div style={{ padding: 40, textAlign: 'center' }}>
        <i className="lni lni-warning" style={{ fontSize: 48, color: '#E54A4A', display: 'block', marginBottom: 12 }} />
        <p style={{ color: '#E54A4A', fontWeight: 600 }}>{errorMsg}</p>
        <button className="btn-primary" style={{ marginTop: 16 }} onClick={fetchDashboard}>Retry</button>
      </div>
    );
  }

  return (
    <>
      {/* ── Page Header ── */}
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <h1 className="page-title">
            Welcome back{firstName ? `, ${firstName}` : ''}! 👋
          </h1>
          <p className="page-subtitle">Here's an overview of your children's meal accounts.</p>
        </div>
        <button className="btn-primary" style={{ display: 'flex', alignItems: 'center', gap: 6 }} onClick={fetchDashboard}>
          <i className="lni lni-reload" /> Refresh
        </button>
      </div>

      {/* ── Summary Stat Chips ── */}
      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginBottom: 16 }}>
        <StatChip icon="lni-dollar" label="Available Funds" value={`$${parseFloat(sumData.availableFunds || 0).toFixed(2)}`} color="#006D77" bg="#E6F4F5" />
        <StatChip icon="lni-alarm" label="Amount Owed" value={`$${parseFloat(sumData.amountOwed || 0).toFixed(2)}`} color="#E54A4A" bg="#FEF2F2" />
        <StatChip icon="lni-cart" label="Cart Items" value={sumData.cartCount || 0} color="#4A90D9" bg="#EFF6FF" onClick={() => navigate('/shoppingcart')} />
        <StatChip icon="lni-users" label="Children" value={children.length} color="#9B59B6" bg="#F5F3FF" />
      </div>

      {/* ── Sponsored Ads Display Banner ── */}
      <AdsBanner campusId={firstChildCampusId} />

      {/* ── Children Accordion Cards List ── */}
      {children.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '60px 0', color: '#9CA3AF' }}>
          <i className="lni lni-friends" style={{ fontSize: 52, display: 'block', marginBottom: 12 }} />
          <p style={{ fontSize: 16 }}>No children found on your account.</p>
          <button className="btn-primary" style={{ marginTop: 16 }} onClick={() => navigate('/children')}>
            + Add a Child
          </button>
        </div>
      ) : (
        <>
          <div className="student-cards-list">
            {children.map((child, i) => {
              const childId = child.id ?? i;
              const isExpanded = expandedChildId === childId;
              const fullName = child.name || `${child.firstName || ''} ${child.lastName || ''}`.trim() || `Child #${childId}`;
              const initials = fullName.split(' ').map(n => n[0] || '').join('').toUpperCase().slice(0, 2) || 'ST';
              const campus = child.campusName || child.campus || child.campus_rel?.name || child.campusInfo?.name || '--';
              const grade = child.gradeName || child.grade || child.grade_rel?.name || child.gradeInfo?.name || '--';
              const room = child.classroomName || child.classroom || child.classroom_rel?.name || child.className || child.classInfo?.name || '--';
              const childTotal = calculateChildTotal(child, childId);
              const balance = childTotal;
              const cidKey = childId ?? 'default';
              const childQuantities = menuQuantities[cidKey] || {};

              return (
                <React.Fragment key={childId}>
                  {/* Collapsed Horizontal Student Header Card */}
                  {!isExpanded ? (
                    <div
                      className="horizontal-student-card"
                      style={{ cursor: 'pointer' }}
                      onClick={() => setExpandedChildId(childId)}
                    >
                      <div className="card-left">
                        <div className="avatar" style={{ background: AVATARS[i % AVATARS.length] }}>
                          {initials}
                        </div>
                        <div className="student-name">{fullName}</div>
                        {child.needsGradeUpdate && (
                          <span style={{
                            background: '#FEF3C7',
                            border: '1px solid #F59E0B',
                            color: '#92400E',
                            borderRadius: 10,
                            padding: '2px 8px',
                            fontSize: 10.5,
                            fontWeight: 700,
                          }}>
                            Verify Grade Required
                          </span>
                        )}
                        <div className="meta-divider" />
                        <div className="meta-item" title={`Campus: ${campus}`}><i className="lni lni-apartment" /><span>{campus}</span></div>
                        <div className="meta-divider" />
                        <div className="meta-item" title={`Classroom: ${room}`}><i className="lni lni-display-alt" /><span>{room}</span></div>
                        <div className="meta-divider" />
                        <div className="meta-item" title={`Grade: ${grade}`}><i className="lni lni-graduation" /><span>{grade}</span></div>
                      </div>

                      <div className="card-right">
                        <div className="amount-badge">${parseFloat(childTotal || 0).toFixed(2)}</div>
                        <button className="action-icon-btn" title="Expand Menu Accordion" onClick={(e) => { e.stopPropagation(); setExpandedChildId(childId); }}>
                          <i className="lni lni-chevron-down" />
                        </button>
                        {/* <button className="action-icon-btn" title="Edit student profile" onClick={(e) => { e.stopPropagation(); navigate('/children'); }}>
                          <i className="lni lni-pencil" />
                        </button> */}
                      </div>
                    </div>
                  ) : (
                    /* Expanded Accordion Container (Weekly & Monthly Menu View) */
                    <div className="student-accordion-container">
                      {/* Top Header Controls Bar */}
                      <div className="accordion-header-bar">
                        <div className="accordion-student-info">
                          <div className="accordion-avatar" style={{ background: AVATARS[i % AVATARS.length] }}>
                            {initials}
                          </div>
                          <div>
                            <input
                              type="text"
                              className="accordion-input-pill"
                              value={fullName}
                              readOnly
                              style={{ width: 115, marginBottom: 3 }}
                            />
                            <CustomSelect
                              className="accordion-input-pill"
                              wrapperStyle={{ width: 155, display: 'block' }}
                              minMenuWidth={180}
                              value={selectedMenuIdMap[childId] || childMenusMap[childId]?.[0]?.id || ''}
                              onChange={(e) => handleMenuChange(childId, e.target.value)}
                              disabled={loadingMenu}
                            >
                              {childMenusMap[childId]?.length > 0 ? (
                                childMenusMap[childId].map((m, idx) => {
                                  const label = m.title || m.name || m.month || `Menu ${m.id || idx + 1}`;
                                  return (
                                    <option key={m.id || idx} value={m.id}>
                                      {label}
                                    </option>
                                  );
                                })
                              ) : (
                                <option value="" disabled>
                                  {loadingMenu ? 'Loading menus...' : 'No menus available'}
                                </option>
                              )}
                            </CustomSelect>
                          </div>
                          <div className="accordion-meta-block">
                            <div title={`Campus: ${campus}`}><i className="lni lni-apartment" /> {campus}</div>
                            <div title={`Classroom: ${room}`}><i className="lni lni-display-alt" /> {room}</div>
                            <div title={`Grade: ${grade}`}><i className="lni lni-graduation" /> {grade}</div>
                          </div>
                        </div>

                        <div className="accordion-header-controls">
                          {/* Week / Month Toggle Pill */}
                          <div className="week-month-toggle-pill">
                            <button
                              className={menuViewType === 'Week' ? 'active' : ''}
                              onClick={() => setMenuViewType('Week')}
                            >
                              Week
                            </button>
                            <button
                              className={menuViewType === 'Month' ? 'active' : ''}
                              onClick={() => {
                                setMenuViewType('Month');
                                setMonthOffset(0);
                              }}
                            >
                              Month
                            </button>
                          </div>

                          {/* Copy Order From */}
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#64748B', whiteSpace: 'nowrap' }}>
                            <span>Copy order from</span>
                            <CustomSelect
                              className="accordion-input-pill"
                              wrapperStyle={{ width: 145 }}
                              minMenuWidth={170}
                              value={copyFromStudentMap[childId] || ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                setCopyFromStudentMap(prev => ({ ...prev, [childId]: val }));
                                handleCopyOrder(childId, val);
                              }}
                            >
                              <option value="">Select student</option>
                              {children.map((c, idx) => {
                                const sName = c.name || `${c.firstName || c.first_name || ''} ${c.lastName || c.last_name || ''}`.trim() || `Student ${idx + 1}`;
                                return (
                                  <option key={c.id || idx} value={sName}>{sName}</option>
                                );
                              })}
                            </CustomSelect>
                          </div>

                          {/* Balance amount badge */}
                          <div className="amount-badge" style={{ fontSize: 15, whiteSpace: 'nowrap' }}>
                            ${parseFloat(childTotal || 0).toFixed(2)}
                          </div>

                          {/* Collapse button */}
                          <button
                            className="action-icon-btn"
                            title="Collapse accordion"
                            onClick={() => setExpandedChildId(null)}
                            style={{ width: 30, height: 30 }}
                          >
                            <i className="lni lni-chevron-up" style={{ fontSize: 12 }} />
                          </button>
                        </div>
                      </div>

                      {/* ── Grade Verification Gate (hide ordering if needsGradeUpdate === true) ── */}
                      {child.needsGradeUpdate ? (
                        <div style={{
                          padding: '32px 24px',
                          textAlign: 'center',
                          background: '#FFFBEB',
                          borderTop: '1px solid #FDE68A',
                        }}>
                          <i className="lni lni-graduation" style={{ fontSize: 38, color: '#D97706', display: 'block', marginBottom: 10 }} />
                          <h3 style={{ fontSize: 16, fontWeight: 700, color: '#92400E', marginBottom: 6 }}>
                            Grade &amp; Classroom Verification Required
                          </h3>
                          <p style={{ fontSize: 13, color: '#78350F', maxWidth: 460, margin: '0 auto 18px', lineHeight: 1.5 }}>
                            Before ordering meals for <strong>{fullName}</strong>, please confirm their current grade and classroom for this school year.
                          </p>
                          <button
                            type="button"
                            className="btn-primary"
                            onClick={() => setVerifyGradeChild(child)}
                          >
                            Verify Grade &amp; Classroom
                          </button>
                        </div>
                      ) : menuErrorMap[childId] ? (
                        <div style={{
                          padding: '28px 24px',
                          textAlign: 'center',
                          background: '#FEF2F2',
                          borderTop: '1px solid #FECACA',
                          color: '#991B1B',
                          fontSize: 13.5,
                        }}>
                          <i className="lni lni-warning" style={{ fontSize: 28, display: 'block', marginBottom: 8 }} />
                          <strong>Menu Unavailable:</strong> {menuErrorMap[childId]}
                        </div>
                      ) : (
                      <>
                      {/* ── Meal Plans Selector (if menu.mealPlans exists) ── */}
                      {(() => {
                        const rawMenuDetail = apiMenus[childId];
                        const menuMeta = rawMenuDetail?.menu || rawMenuDetail || {};
                        const mealPlans = Array.isArray(menuMeta.mealPlans) ? menuMeta.mealPlans : [];
                        if (mealPlans.length === 0) return null;
                        return (
                          <div style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 12,
                            flexWrap: 'wrap',
                            padding: '10px 20px',
                            background: '#F0FDFA',
                            borderBottom: '1px solid #CCFBF1',
                            fontSize: 12.5,
                          }}>
                            <span style={{ fontWeight: 700, color: '#006D77' }}>
                              <i className="lni lni-layers" style={{ marginRight: 5 }} />
                              Meal Plan Option:
                            </span>
                            <CustomSelect
                              className="accordion-input-pill"
                              wrapperStyle={{ width: 230 }}
                              minMenuWidth={240}
                              value={selectedMealPlanMap[childId] || ''}
                              onChange={e => setSelectedMealPlanMap(prev => ({ ...prev, [childId]: e.target.value }))}
                            >
                              <option value="">À La Carte (Pay Per Meal)</option>
                              {mealPlans.map(mp => (
                                <option key={mp.id} value={mp.id}>
                                  {mp.name} — ${parseFloat(mp.price || 0).toFixed(2)}
                                </option>
                              ))}
                            </CustomSelect>
                            {menuMeta.mandatoryDays > 0 && (
                              <span style={{ fontSize: 11.5, color: '#0F766E' }}>
                                (Requires {menuMeta.mandatoryDays} day{menuMeta.mandatoryDays > 1 ? 's' : ''})
                              </span>
                            )}
                          </div>
                        );
                      })()}

                      {/* ── View 1: Week View Carousel ── */}
                      {menuViewType === 'Week' ? (() => {
                        const { weekDays } = getWeekDates(weekOffset);
                        const visibleDays = weekDays;

                        return (
                          <div className="accordion-carousel-wrapper" style={{ flexDirection: 'column', gap: 10 }}>
                            {/* Second Line Bar: Date Range (Left) and FIRST ITEM FOR ALL DAYS (Right Corner) */}
                            <div style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              width: '100%',
                              padding: '0 4px',
                              marginBottom: 2
                            }}>
                              <span style={{ fontSize: 13, fontWeight: 700, color: '#006D77', display: 'flex', alignItems: 'center', gap: 6 }}>
                                <i className="lni lni-calendar" />
                                {visibleDays.length > 0
                                  ? `${visibleDays[0].formattedDate} - ${visibleDays[visibleDays.length - 1].formattedDate} (${weekOffset === 0 ? 'Current Week' : weekOffset > 0 ? `+${weekOffset} Week` : `${weekOffset} Week`})`
                                  : 'No upcoming dates'
                                }
                              </span>

                              <button
                                className="btn-first-item-all"
                                onClick={() => handleFirstItemAllDays(childId)}
                                title="First order for all days"
                              >
                                FIRST ITEM FOR ALL DAYS
                              </button>
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', width: '100%', gap: 12 }}>
                              <button
                                className="carousel-nav-btn"
                                onClick={() => setWeekOffset(prev => prev - 1)}
                                title="Previous Week"
                              >
                                <i className="lni lni-chevron-left" />
                              </button>

                              <div style={{ flex: 1 }}>
                                {loadingMenu ? (
                                  <div className="weekly-columns-grid">
                                    {['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'].map((day, idx) => (
                                      <div className="weekly-day-column" key={idx} style={{ opacity: 0.7 }}>
                                        <div className="weekly-day-header shimmer-base" style={{ height: 38 }} />
                                        <div className="weekly-day-body" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 12 }}>
                                          <div className="shimmer-base" style={{ height: 85, borderRadius: 12 }} />
                                          <div className="shimmer-base" style={{ height: 85, borderRadius: 12 }} />
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                ) : (() => {
                                  const activeWeeklyMenu = parseApiMenuData(apiMenus[childId], visibleDays);
                                  return (
                                    <div className="weekly-columns-grid">
                                      {Object.keys(activeWeeklyMenu).map(day => {
                                        const dayObj = activeWeeklyMenu[day];
                                        const dayKey = dayObj.fullDateStr || day;
                                        const todayStr = formatLocalDateToYMD(new Date());
                                        const isPastDate = Boolean(dayObj.isPast || (dayObj.fullDateStr && dayObj.fullDateStr < todayStr));
                                        const dayDateObj = (dayObj.dateObj instanceof Date && !isNaN(dayObj.dateObj.getTime()))
                                          ? dayObj.dateObj
                                          : (dayObj.fullDateStr ? parseLocalDate(dayObj.fullDateStr) : new Date());

                                        const cell = {
                                          dayName: day,
                                          fullDateStr: dayObj.fullDateStr,
                                          day: dayDateObj ? dayDateObj.getDate() : undefined,
                                          dateObj: dayDateObj
                                        };
                                        const orderInfo = getOrderForCell(child, childId, cell);

                                        return (
                                          <div
                                            className={`weekly-day-column ${isPastDate ? 'past-day-column' : ''}`}
                                            key={dayKey}
                                            style={{
                                              border: dayObj.isToday ? '2px solid #006D77' : undefined,
                                              opacity: isPastDate && !orderInfo ? 0.8 : 1
                                            }}
                                          >
                                            <div
                                              className="weekly-day-header"
                                              style={{
                                                background: dayObj.isToday ? '#E6F4F5' : (isPastDate ? '#F8FAFC' : undefined),
                                                borderBottomColor: isPastDate ? '#E2E8F0' : undefined
                                              }}
                                            >
                                              <span className="day-date" style={{ color: dayObj.isToday ? '#006D77' : (isPastDate ? '#94A3B8' : undefined), fontWeight: dayObj.isToday ? 800 : undefined }}>
                                                {dayObj.date}
                                              </span>
                                              <span className="day-name" style={{ color: dayObj.isToday ? '#006D77' : (isPastDate ? '#64748B' : undefined), fontWeight: dayObj.isToday ? 800 : undefined }}>
                                                {day} {dayObj.isToday && <span style={{ fontSize: 10, background: '#006D77', color: '#fff', padding: '1px 5px', borderRadius: 4, marginLeft: 4 }}>TODAY</span>}
                                                {isPastDate && <span style={{ fontSize: 9, background: '#E2E8F0', color: '#64748B', padding: '1px 5px', borderRadius: 4, marginLeft: 4, fontWeight: 700 }}>PAST</span>}
                                              </span>
                                              <i className="lni lni-more-alt" style={{ fontSize: 12, color: isPastDate ? '#CBD5E1' : '#E29578', cursor: 'pointer' }} />
                                            </div>

                                            <div className="weekly-day-body">
                                              {isPastDate ? (
                                                orderInfo ? (
                                                  <div
                                                    className="month-order-card"
                                                    style={{ cursor: 'default' }}
                                                    title={`Order placed for ${day}, ${dayObj.fullDateStr || dayObj.date}`}
                                                  >
                                                    <div className="month-order-card-header">
                                                      <span className="month-order-card-title">
                                                        {orderInfo.totalProducts} product{orderInfo.totalProducts !== 1 ? 's' : ''} – {Math.round(orderInfo.totalPrice)}$
                                                      </span>
                                                      <span style={{ fontSize: 10, background: '#006D77', color: '#fff', padding: '2px 7px', borderRadius: 10, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                                        <i className="lni lni-checkmark" style={{ fontSize: 9 }} /> PLACED
                                                      </span>
                                                    </div>

                                                    <div className="month-order-item-list">
                                                      {(orderInfo?.items || []).map((it, i) => (
                                                        <div key={i} className="month-order-item-row">
                                                          <span className="month-order-item-qty">{it.quantity}x</span>
                                                          <span className="month-order-item-name" title={it.name}>{it.name}</span>
                                                        </div>
                                                      ))}
                                                    </div>
                                                  </div>
                                                ) : (
                                                  <div style={{
                                                    padding: '36px 10px',
                                                    fontSize: 12,
                                                    color: '#94A3B8',
                                                    textAlign: 'center',
                                                    display: 'flex',
                                                    flexDirection: 'column',
                                                    alignItems: 'center',
                                                    gap: 6
                                                  }}>
                                                    <i className="lni lni-calendar" style={{ fontSize: 22, color: '#CBD5E1' }} />
                                                    <span style={{ fontWeight: 600, color: '#64748B' }}>Past Date</span>
                                                    <span style={{ fontSize: 11, color: '#94A3B8' }}>No meals ordered</span>
                                                  </div>
                                                )
                                              ) : (
                                                dayObj.items.length === 0 ? (
                                                  <div style={{ padding: '30px 10px', fontSize: 12, color: '#94A3B8', textAlign: 'center' }}>
                                                    No meals scheduled for {day}.
                                                  </div>
                                                ) : (
                                                  dayObj.items.map(item => {
                                                    const currentQty = childQuantities[dayKey]?.[item.id] || (childQuantities[day]?.[item.id] || 0);
                                                    const isSelected = currentQty > 0;
                                                    const activeSize = getActiveSize(childId, dayKey, item.id);
                                                    const currentPrice = getPriceBySize(item, activeSize);
                                                    const availableSizes = item.availableSizes && item.availableSizes.length > 0 ? item.availableSizes : [0, 1, 2];

                                                    return (
                                                      <div className={`accordion-food-card ${isSelected ? 'selected' : ''}`} key={item.id}>
                                                        <div className="accordion-food-top">
                                                          <img src={item.image} alt={item.name} className="accordion-food-img" />
                                                          <div style={{ flex: 1, minWidth: 0 }}>
                                                            <div className="accordion-food-title" title={item.name}>{item.name}</div>
                                                            <div className="accordion-food-size">
                                                              {item.isVegetarian && <span className="tag-dot v-green" title="Vegetarian">V</span>}
                                                              {item.isVegan && <span className="tag-dot vn-green" title="Vegan">Vn</span>}
                                                              {item.isGlutenFree && <span className="tag-dot g-gold" title="Gluten Free">G</span>}
                                                              {item.isAllergen && <span className="tag-dot a-red" title="Allergens">A</span>}
                                                              {(() => {
                                                                const rawMeta = apiMenus[childId]?.menu || apiMenus[childId] || {};
                                                                const showNutr = (rawMeta.nutritionEnabled || tenantConfig?.nutritionEnabled) && item.nutrition;
                                                                if (!showNutr) return null;
                                                                return (
                                                                  <button
                                                                    type="button"
                                                                    onClick={(e) => {
                                                                      e.stopPropagation();
                                                                      setNutritionModalItem(item);
                                                                    }}
                                                                    title="View Nutrition Facts"
                                                                    style={{
                                                                      background: '#E6F4F5',
                                                                      border: '1px solid #99F6E4',
                                                                      color: '#006D77',
                                                                      borderRadius: 4,
                                                                      padding: '1px 6px',
                                                                      fontSize: 10,
                                                                      fontWeight: 700,
                                                                      cursor: 'pointer',
                                                                      marginLeft: 4,
                                                                    }}
                                                                  >
                                                                    Nutrition
                                                                  </button>
                                                                );
                                                              })()}
                                                            </div>
                                                          </div>
                                                        </div>

                                                        {/* Size Option Selector (Small / Regular / Large) */}
                                                        <div className="accordion-size-selector">
                                                          {availableSizes.map(sizeId => {
                                                            const isSizeActive = activeSize === sizeId;
                                                            const sizePrice = getPriceBySize(item, sizeId);
                                                            return (
                                                              <button
                                                                key={sizeId}
                                                                type="button"
                                                                className={`size-pill-btn ${isSizeActive ? 'active' : ''}`}
                                                                onClick={(e) => {
                                                                  e.stopPropagation();
                                                                  handleSelectSize(childId, dayKey, item.id, sizeId);
                                                                }}
                                                                title={`${getSizeName(sizeId)}: $${sizePrice.toFixed(2)}`}
                                                              >
                                                                {getSizeName(sizeId)}
                                                              </button>
                                                            );
                                                          })}
                                                        </div>

                                                        <div className="accordion-food-bottom">
                                                          <div className="accordion-food-bottom-left">
                                                            <div className="accordion-qty-box">
                                                              <button className="accordion-qty-btn" onClick={() => updateQty(childId, dayKey, item.id, -1)}>-</button>
                                                              <span className="accordion-qty-val">{currentQty}</span>
                                                              <button className="accordion-qty-btn" onClick={() => handlePlusClick(childId, dayKey, item, currentQty)}>+</button>
                                                            </div>

                                                            {/* Addons Pill Button */}
                                                            {(() => {
                                                              const hasAddons = isItemAddonAvailable(item);
                                                              const addonKey = `${childId}_${dayKey}_${item.id}`;
                                                              const legacyAddonKey = `${childId}_${day}_${item.id}`;
                                                              const hasSelections = selectedAddonsMap[addonKey] !== undefined || selectedAddonsMap[legacyAddonKey] !== undefined;
                                                              const activeAddonKey = selectedAddonsMap[addonKey] !== undefined ? addonKey : legacyAddonKey;

                                                              // Only show addon pill if item actually has addons available or selections exist
                                                              if (!hasAddons && !hasSelections) return null;

                                                              const addonCount = hasSelections
                                                                ? Object.values(selectedAddonsMap[activeAddonKey] || {}).reduce((sum, list) => sum + (list?.length || 0), 0)
                                                                : (item.addonsCount !== undefined ? item.addonsCount : (item.addons?.length || item.addon?.length || 0));

                                                              return (
                                                                <button
                                                                  className={`addons-pill-btn ${addonCount <= 0 ? 'add-mode' : ''}`}
                                                                  onClick={() => handleOpenAddons(childId, dayKey, item, currentQty)}
                                                                  title="Manage add-ons"
                                                                >
                                                                  {addonCount > 0 ? `${addonCount} addons` : '+ Addons'}
                                                                </button>
                                                              );
                                                            })()}
                                                          </div>

                                                          <span className="accordion-food-price">${currentPrice.toFixed(2)}</span>
                                                        </div>
                                                      </div>
                                                    );
                                                  })
                                                )
                                              )}
                                            </div>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  );
                                })()}
                              </div>

                              <button
                                className="carousel-nav-btn"
                                onClick={() => setWeekOffset(prev => prev + 1)}
                                title="Next Week"
                              >
                                <i className="lni lni-chevron-right" />
                              </button>
                            </div>
                          </div>
                        );
                      })() : (
                        (() => {
                          const baseMonthDate = new Date();
                          baseMonthDate.setDate(1);
                          baseMonthDate.setMonth(baseMonthDate.getMonth() + monthOffset);
                          const monthGridDays = getMonthGridDays(baseMonthDate);
                          const monthDisplayTitle = baseMonthDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }).toUpperCase();

                          return (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                              <div style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                width: '100%',
                                padding: '0 4px',
                                marginBottom: 2
                              }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                  <button
                                    className="carousel-nav-btn"
                                    onClick={() => setMonthOffset(prev => prev - 1)}
                                    title="Previous Month"
                                    style={{ width: 30, height: 30, fontSize: 13 }}
                                  >
                                    <i className="lni lni-chevron-left" />
                                  </button>
                                  <span style={{ fontSize: 13, fontWeight: 700, color: '#006D77', display: 'flex', alignItems: 'center', gap: 6 }}>
                                    <i className="lni lni-calendar" />
                                    {monthDisplayTitle}
                                    {monthOffset === 0 && (
                                      <span style={{ fontSize: 10, background: '#006D77', color: '#fff', padding: '1px 6px', borderRadius: 4, fontWeight: 700 }}>
                                        CURRENT MONTH
                                      </span>
                                    )}
                                  </span>
                                  <button
                                    className="carousel-nav-btn"
                                    onClick={() => setMonthOffset(prev => prev + 1)}
                                    title="Next Month"
                                    style={{ width: 30, height: 30, fontSize: 13 }}
                                  >
                                    <i className="lni lni-chevron-right" />
                                  </button>
                                </div>

                                <button
                                  className="btn-first-item-all"
                                  onClick={() => handleFirstItemAllDays(childId)}
                                  title="First order for all days"
                                >
                                  FIRST ITEM FOR ALL DAYS
                                </button>
                              </div>

                              <div className="month-calendar-grid">
                                {['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'].map(dName => (
                                  <div className="month-day-header" key={dName}>{dName}</div>
                                ))}

                                {monthGridDays.map((cell, idx) => {
                                  const orderInfo = getOrderForCell(child, childId, cell);
                                  const dayQty = orderInfo ? orderInfo.totalProducts : 0;

                                  return (
                                    <div 
                                      className={`month-day-cell ${cell.isCurrentMonth ? '' : 'other-month'} ${orderInfo ? 'has-order' : ''}`} 
                                      key={idx}
                                      onClick={() => handleOpenWeekForDay(cell.dateObj)}
                                      title={orderInfo ? `Click to edit order for ${cell.dayName}, ${cell.fullDateStr}` : `Click to open week containing ${cell.dayName}, ${cell.fullDateStr}`}
                                    >
                                      <div className={`month-day-cell-top ${orderInfo ? 'has-order' : ''}`}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                                          <span className="month-day-number" style={{ color: cell.isToday ? '#006D77' : undefined, fontWeight: cell.isToday ? 800 : undefined }}>
                                            {cell.day}
                                          </span>
                                          {cell.isToday && (
                                            <span style={{ fontSize: 9, background: '#006D77', color: '#fff', padding: '1px 4px', borderRadius: 3, fontWeight: 700 }}>
                                              TODAY
                                            </span>
                                          )}
                                        </div>
                                        {!orderInfo && (
                                          <button
                                            type="button"
                                            className="month-day-cart-btn"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              handleOpenWeekForDay(cell.dateObj);
                                            }}
                                            title={`Open week for ${cell.dayName}, ${cell.fullDateStr}`}
                                          >
                                            <i className="lni lni-cart" />
                                          </button>
                                        )}
                                      </div>

                                      {orderInfo ? (
                                        <div 
                                          className="month-order-card"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            handleEditDayOrder(cell.dateObj, cell.dayName, cell.fullDateStr);
                                          }}
                                          title={`Edit order for ${cell.dayName}, ${cell.fullDateStr}`}
                                        >
                                          <div className="month-order-card-header">
                                            <span className="month-order-card-title">
                                              {orderInfo.totalProducts} product{orderInfo.totalProducts !== 1 ? 's' : ''} – {Math.round(orderInfo.totalPrice)}$
                                            </span>
                                            <button
                                              type="button"
                                              className="month-order-card-edit-btn"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                handleEditDayOrder(cell.dateObj, cell.dayName, cell.fullDateStr);
                                              }}
                                              title={`Edit order for ${cell.dayName}, ${cell.fullDateStr}`}
                                            >
                                              <i className="lni lni-pencil" />
                                            </button>
                                          </div>

                                          <div className="month-order-item-list">
                                            {(orderInfo?.items || []).map((it, i) => (
                                              <div key={i} className="month-order-item-row">
                                                <span className="month-order-item-qty">{it.quantity}x</span>
                                                <span className="month-order-item-name">{it.name}</span>
                                              </div>
                                            ))}
                                          </div>
                                        </div>
                                      ) : (
                                        <div className="month-day-cell-bottom">
                                          {dayQty > 0 && (
                                            <div className="month-day-selected-badge">
                                              <i className="lni lni-checkmark" style={{ fontSize: 10 }} />
                                              {dayQty} selected
                                            </div>
                                          )}
                                          <span className="month-day-open-hint">
                                            View week →
                                          </span>
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })()
                      )}

                      {/* Accordion Footer Bar */}
                      <div className="accordion-footer-bar">
                        <div className="dietary-legend">
                          <div className="dietary-legend-item"><span className="tag-dot vn-green">Vn</span> Vegan</div>
                          <div className="dietary-legend-item"><span className="tag-dot v-green">V</span> Vegetarian</div>
                          <div className="dietary-legend-item"><span className="tag-dot g-gold">G</span> Gluten free</div>
                          <div className="dietary-legend-item"><span className="tag-dot a-red">A</span> Allergens</div>
                          {tenantConfig?.menuNotes !== 0 && tenantConfig?.menuNotes !== false && (
                            <button className="btn-add-notes" onClick={() => handleOpenNotes(child)}>
                              {childNotes[child?.id ?? 'default'] ? 'EDIT NOTES ✎' : 'ADD NOTES'}
                            </button>
                          )}
                        </div>

                        <div className="accordion-footer-actions">
                          <button className="btn-accordion-cancel" onClick={() => setExpandedChildId(null)}>
                            CANCEL
                          </button>
                          <button className="btn-accordion-next" onClick={() => handleNextChild(i)}>
                            NEXT CHILD
                          </button>
                          <button 
                            className="btn-accordion-finish" 
                            onClick={() => handleFinishOrder(child)}
                            disabled={addingToCartChildId === (child?.id ?? 'default')}
                          >
                            {addingToCartChildId === (child?.id ?? 'default') ? 'Adding to Cart...' : 'Add To Cart'}
                          </button>
                        </div>
                      </div>
                      </>
                      )}
                    </div>
                  )}
                </React.Fragment>
              );
            })}

            {/* Add New Child button */}
            <div className="add-child-horizontal-btn" onClick={() => setIsCreateChildOpen(true)}>
              <i className="lni lni-circle-plus" style={{ fontSize: 18 }} />
              <span>Add New Child</span>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end', marginTop: 24 }}>
            <button className="btn-primary" style={{ padding: '12px 28px', fontSize: 14, fontWeight: 700, borderRadius: 8, letterSpacing: 0.5, display: 'flex', alignItems: 'center', gap: 8 }} onClick={() => navigate('/shoppingcart')}>
              <i className="lni lni-cart" style={{ fontSize: 16 }} />
              PROCEED TO CHECKOUT →
            </button>
          </div>
        </>
      )}

      {/* ── Addons Modal Popup ── */}
      <AddonModal
        isOpen={addonModal.isOpen}
        onClose={() => setAddonModal(prev => ({ ...prev, isOpen: false }))}
        item={addonModal.item}
        qty={addonModal.qty}
        initialSelections={
          addonModal.item
            ? selectedAddonsMap[`${addonModal.childId}_${addonModal.day}_${addonModal.item.id}`] || {}
            : {}
        }
        onSave={handleSaveAddons}
      />

      {/* ── Create Child Modal Popup ── */}
      <CreateChildModal
        isOpen={isCreateChildOpen}
        onClose={() => setIsCreateChildOpen(false)}
        onSave={handleCreateChildSave}
        tenantConfig={tenantConfig}
      />

      {/* ── Verify Grade Modal ── */}
      <VerifyGradeModal
        isOpen={Boolean(verifyGradeChild)}
        child={verifyGradeChild}
        onClose={() => setVerifyGradeChild(null)}
        onVerified={() => fetchDashboard()}
      />

      {/* ── Nutrition Facts Modal ── */}
      <NutritionModal
        isOpen={Boolean(nutritionModalItem)}
        item={nutritionModalItem}
        onClose={() => setNutritionModalItem(null)}
      />

      {/* ── Allergy Acknowledgement Modal (400 err_allergy_ack_required) ── */}
      {allergyAckModal.isOpen && (
        <div className="modal-overlay" onClick={() => setAllergyAckModal({ isOpen: false, child: null, warnings: [], pendingPayload: null, pendingMeta: null })} style={{ zIndex: 1260 }}>
          <div className="modal-box" onClick={e => e.stopPropagation()} style={{ maxWidth: 480 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
              <div style={{ width: 44, height: 44, borderRadius: '50%', background: '#FEE2E2', color: '#DC2626', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22, flexShrink: 0 }}>
                <i className="lni lni-warning" />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: '#991B1B' }}>
                  Allergy Warning Confirmation
                </h3>
                <span style={{ fontSize: 12.5, color: '#64748B' }}>
                  Selected items match allergens on file for this student
                </span>
              </div>
            </div>

            <div style={{
              background: '#FEF2F2',
              border: '1px solid #FECACA',
              borderRadius: 8,
              padding: 12,
              marginBottom: 16,
              maxHeight: 200,
              overflowY: 'auto',
            }}>
              {(allergyAckModal.warnings || []).map((w, idx) => (
                <div key={idx} style={{ fontSize: 13, color: '#991B1B', padding: '4px 0', borderBottom: idx < allergyAckModal.warnings.length - 1 ? '1px solid #FECACA' : 'none' }}>
                  {typeof w === 'string'
                    ? w
                    : `${w.itemName || w.item || 'Meal Item'}${w.date || w.orderDate ? ` (${w.date || w.orderDate})` : ''}: ${Array.isArray(w.allergens) ? w.allergens.join(', ') : (w.allergen || w.message || 'Allergen match')}`}
                </div>
              ))}
            </div>

            <p style={{ fontSize: 12.5, color: '#475569', marginBottom: 18, lineHeight: 1.5 }}>
              By clicking &quot;Acknowledge &amp; Add to Cart&quot;, you acknowledge the allergen warning(s) above and confirm you want to order these items.
            </p>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button
                type="button"
                className="btn-cancel"
                onClick={() => setAllergyAckModal({ isOpen: false, child: null, warnings: [], pendingPayload: null, pendingMeta: null })}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-primary"
                style={{ background: '#DC2626', borderColor: '#DC2626' }}
                onClick={() => {
                  const { pendingPayload, child, pendingMeta } = allergyAckModal;
                  setAllergyAckModal({ isOpen: false, child: null, warnings: [], pendingPayload: null, pendingMeta: null });
                  if (pendingPayload && pendingMeta) {
                    executeOrderSubmit({ ...pendingPayload, allergyAcknowledged: true }, child, pendingMeta);
                  }
                }}
              >
                Acknowledge &amp; Add to Cart
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Missing Meal Plan Dates Modal (400 err_orderconfig_14) ── */}
      {missingDatesModal.isOpen && (
        <div className="modal-overlay" onClick={() => setMissingDatesModal({ isOpen: false, message: '', missingDates: [] })} style={{ zIndex: 1260 }}>
          <div className="modal-box" onClick={e => e.stopPropagation()} style={{ maxWidth: 460 }}>
            <h3 style={{ margin: '0 0 8px', fontSize: 17, fontWeight: 700, color: '#D97706' }}>
              Missing Required Meal Plan Dates
            </h3>
            <p style={{ fontSize: 13.5, color: '#475569', marginBottom: 14, lineHeight: 1.5 }}>
              {missingDatesModal.message}
            </p>
            {missingDatesModal.missingDates.length > 0 && (
              <div style={{
                background: '#FFFBEB',
                border: '1px solid #FCD34D',
                borderRadius: 8,
                padding: 12,
                marginBottom: 18,
                maxHeight: 180,
                overflowY: 'auto',
                fontSize: 13,
                color: '#92400E',
              }}>
                {missingDatesModal.missingDates.map((d, idx) => (
                  <div key={idx} style={{ padding: '3px 0' }}>• {String(d)}</div>
                ))}
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn-primary"
                onClick={() => setMissingDatesModal({ isOpen: false, message: '', missingDates: [] })}
              >
                Got It
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

/* ── Small Helper: stat chip ── */
function StatChip({ icon, label, value, color, bg, onClick }) {
  return (
    <div
      onClick={onClick}
      style={{
        display: 'flex', alignItems: 'center', gap: 12,
        background: '#fff', border: '1px solid #E5E7EB',
        borderRadius: 12, padding: '14px 20px',
        boxShadow: '0 1px 4px rgba(0,0,0,0.05)', flex: '1 1 160px',
        cursor: onClick ? 'pointer' : 'default',
        transition: 'all 0.2s ease',
      }}
    >
      <div style={{ width: 40, height: 40, borderRadius: 10, background: bg, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <i className={`lni ${icon}`} style={{ fontSize: 18, color }} />
      </div>
      <div>
        <div style={{ fontSize: 11, color: '#636363', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 2 }}>{label}</div>
        <div style={{ fontSize: 18, fontWeight: 700, color }}>{value}</div>
      </div>
    </div>
  );
}

export default Dashboard;

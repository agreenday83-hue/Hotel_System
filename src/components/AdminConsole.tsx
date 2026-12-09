import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Calculator,
  Check,
  Compass,
  Copy,
  Database,
  Download,
  Eye,
  EyeOff,
  LayoutGrid,
  Link2,
  MapPin,
  Phone,
  Printer,
  QrCode,
  Receipt,
  RotateCcw,
  Search,
  Share2,
  ShieldCheck,
  Trash2,
  TrendingUp,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { api, setAuthToken } from '../lib/api';
import { type AppLanguage, getI18nForLang, useI18n } from '../lib/i18n';
import {
  captureElementToPngAndShare,
  fileToBase64,
  generateQrPngDataUrl,
  getEffectiveLogoSrc,
  isSafeHttpUrl,
  normalizeBedsFormula,
  normalizeMapUrl,
  PROGRAM_ICON_URL,
  SoundFX,
} from '../lib/utils';
import type {
  AppStateResponse,
  CheckoutReportResponse,
  ColorTheme,
  ExpenseCategorySummary,
  HotelBrandInfo,
  HrEntryKind,
  RoomData,
  RoomType,
} from '../types';
import { AdminFirebaseDataModal } from './AdminFirebaseDataModal';
import { type PrintPayload, UnifiedPrintHeader } from './PrintSheet';
import {
  DocumentLangSelector,
  HotelLogo,
  ProgramIconImg,
  ThemeSwitcherButton,
} from './ShellComponents';
import { StaffHrModal } from './StaffHrModal';

interface Props {
  appState: AppStateResponse;
  theme: ColorTheme;
  onThemeChange: (t: ColorTheme) => void;
  onStateUpdated: (next: AppStateResponse) => void;
  onGoToDashboard: () => void;
  onPrint: (payload: PrintPayload) => void;
  showAlert: (title: string, msg: string, tone: 'info' | 'success' | 'warn' | 'error') => void;
}

const ROOM_TYPES: RoomType[] = [
  'مفردة',
  'مزدوجة',
  'ثلاثية',
  'رباعية',
  'غرفة وصالة',
  'غرفتين وصالة',
  'VIP',
];

const PAYMENT_KEYS = ['نقدي', 'FIB', 'Zaincash', 'Fastpay', 'Qcard', 'كروب / شركة'];

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function firstDayOfMonthIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}

export const AdminConsole: React.FC<Props> = ({
  appState,
  theme,
  onThemeChange,
  onStateUpdated,
  onGoToDashboard,
  onPrint,
  showAlert,
}) => {
  const { t, tf, lang, trStatus, trType, trPayment, trError } = useI18n();
  const [docLang, setDocLang] = useState<AppLanguage>(lang);
  const [busy, setBusy] = useState(false);
  const [showFirebaseData, setShowFirebaseData] = useState(false);
  const [showHotelLinkCard, setShowHotelLinkCard] = useState(false);
  const [showActivationCard, setShowActivationCard] = useState(false);

  useEffect(() => {
    setDocLang(lang);
  }, [lang]);

  const docI18n = getI18nForLang(docLang);

  // Employees & Admin credentials
  const [empName, setEmpName] = useState('');
  const [empPass, setEmpPass] = useState('');
  const [editEmp, setEditEmp] = useState<{
    idx: number;
    originalName: string;
    name: string;
    pass: string;
  } | null>(null);
  const [deleteEmpTarget, setDeleteEmpTarget] = useState<{ idx: number; name: string } | null>(
    null
  );
  const [currAdminPass, setCurrAdminPass] = useState('');
  const [newAdminPass, setNewAdminPass] = useState('');

  // Staff HR & Payroll Sheet
  const [showHrModal, setShowHrModal] = useState(false);
  const [hrInitialEmpName, setHrInitialEmpName] = useState<string | undefined>(undefined);

  // Expenses Manager & Live Financial Comparison
  const [expCatChoice, setExpCatChoice] = useState<string>('__NEW__');
  const [expNewCatName, setExpNewCatName] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expDate, setExpDate] = useState(todayIso());
  const [expNote, setExpNote] = useState('');
  const [expPeriodFilter, setExpPeriodFilter] = useState<'month' | 'all'>('month');
  const [liveMonthReport, setLiveMonthReport] = useState<CheckoutReportResponse | null>(null);
  const [liveAllReport, setLiveAllReport] = useState<CheckoutReportResponse | null>(null);
  const hasAutoSelectedCategoryRef = useRef(false);

  // Revenue, Employees, Expenses/HR & Smart Net Profit Reports Modal
  const [showReportsModal, setShowReportsModal] = useState(false);
  const [reportTab, setReportTab] = useState<'revenue' | 'employees' | 'expenses_hr' | 'net_profit'>(
    'revenue'
  );
  const [repFrom, setRepFrom] = useState(firstDayOfMonthIso());
  const [repTo, setRepTo] = useState(todayIso());
  const [reportData, setReportData] = useState<CheckoutReportResponse | null>(null);
  const [taxPercentInput, setTaxPercentInput] = useState(String(Number(appState.taxPercent || 0)));
  const reportCaptureRef = useRef<HTMLDivElement>(null);
  const employeeReportCaptureRef = useRef<HTMLDivElement>(null);
  const netProfitCaptureRef = useRef<HTMLDivElement>(null);

  // Rooms
  const [roomNumber, setRoomNumber] = useState('');
  const [roomType, setRoomType] = useState<RoomType>('مفردة');
  const [roomBeds, setRoomBeds] = useState('1');
  const [editRoom, setEditRoom] = useState<{
    rowIndex: number;
    number: string;
    type: RoomType;
    beds: string;
    status: string;
    isMaintenance: boolean;
    images: string[];
  } | null>(null);
  const [deleteRoomTarget, setDeleteRoomTarget] = useState<RoomData | null>(null);

  // Media & Showcase inputs
  const logoFileRef = useRef<HTMLInputElement>(null);
  const carouselFileRef = useRef<HTMLInputElement>(null);
  const roomPhotosFileRef = useRef<HTMLInputElement>(null);

  const [newCarouselText, setNewCarouselText] = useState('');
  const [editableTexts, setEditableTexts] = useState<string[]>(appState.carouselTexts || []);
  const [mediaRoomRowIndex, setMediaRoomRowIndex] = useState<number>(
    appState.rooms[0]?.rowIndex || 0
  );

  // Contact & Location
  const [hotelName, setHotelName] = useState(appState.hotelName || '');
  const [hotelPhone, setHotelPhone] = useState(appState.hotelPhone || '');
  const [hotelPhone1, setHotelPhone1] = useState(
    appState.hotelPhone1 || appState.hotelPhone || ''
  );
  const [hotelPhone2, setHotelPhone2] = useState(appState.hotelPhone2 || '');
  const [hotelPhone3, setHotelPhone3] = useState(appState.hotelPhone3 || '');
  const [hotelAddress, setHotelAddress] = useState(appState.hotelAddress || '');
  const [hotelEmail, setHotelEmail] = useState(appState.hotelEmail || '');
  const [hotelMapUrl, setHotelMapUrl] = useState(appState.hotelMapUrl || '');

  useEffect(() => {
    setHotelName(appState.hotelName || '');
    setHotelPhone(appState.hotelPhone || '');
    setHotelPhone1(appState.hotelPhone1 || appState.hotelPhone || '');
    setHotelPhone2(appState.hotelPhone2 || '');
    setHotelPhone3(appState.hotelPhone3 || '');
    setHotelAddress(appState.hotelAddress || '');
    setHotelEmail(appState.hotelEmail || '');
    setHotelMapUrl(appState.hotelMapUrl || '');
    setEditableTexts(appState.carouselTexts || []);
    if (!mediaRoomRowIndex && appState.rooms.length > 0) {
      setMediaRoomRowIndex(appState.rooms[0].rowIndex);
    }
  }, [appState, mediaRoomRowIndex]);

  const brand: HotelBrandInfo = useMemo(
    () => ({
      hotelName: appState.hotelName,
      hotelPhone: appState.hotelPhone,
      hotelPhone1: appState.hotelPhone1,
      hotelPhone2: appState.hotelPhone2,
      hotelPhone3: appState.hotelPhone3,
      hotelPhones: appState.hotelPhones,
      hotelAddress: appState.hotelAddress,
      hotelEmail: appState.hotelEmail,
      hotelMapUrl: appState.hotelMapUrl,
      hotelLogo: appState.hotelLogo,
      appIcon: PROGRAM_ICON_URL,
      hotelBarcode: appState.hotelBarcode,
      hotelLocationQr: appState.hotelLocationQr,
      appWebUrl: appState.appWebUrl,
    }),
    [appState]
  );

  const normalizedMapPreviewUrl = useMemo(() => normalizeMapUrl(hotelMapUrl), [hotelMapUrl]);
  const liveLocationQrPreview = useMemo(() => {
    if (!normalizedMapPreviewUrl) return '';
    return generateQrPngDataUrl(normalizedMapPreviewUrl, 240, {
      icon: 'location',
    });
  }, [normalizedMapPreviewUrl]);

  useEffect(() => {
    setTaxPercentInput(String(Number(appState.taxPercent || 0)));
  }, [appState.taxPercent]);

  const expenseCategories = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const ex of appState.expenses || []) {
      const cat = String(ex.category || '').trim();
      if (cat && !seen.has(cat)) {
        seen.add(cat);
        list.push(cat);
      }
    }
    return list;
  }, [appState.expenses]);

  useEffect(() => {
    if (!hasAutoSelectedCategoryRef.current && expenseCategories.length > 0) {
      hasAutoSelectedCategoryRef.current = true;
      setExpCatChoice(expenseCategories[0]);
    } else if (
      expCatChoice !== '__NEW__' &&
      expenseCategories.length > 0 &&
      !expenseCategories.includes(expCatChoice)
    ) {
      setExpCatChoice(expenseCategories[0]);
    } else if (expenseCategories.length === 0) {
      setExpCatChoice('__NEW__');
    }
  }, [expenseCategories, expCatChoice]);

  useEffect(() => {
    let active = true;
    void api
      .getCheckoutReportByRoom(firstDayOfMonthIso(), todayIso())
      .then((res) => {
        if (active) setLiveMonthReport(res);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (expPeriodFilter !== 'all' || liveAllReport) return;
    let active = true;
    void api
      .getCheckoutReportByRoom('2000-01-01', '2099-12-31')
      .then((res) => {
        if (active) setLiveAllReport(res);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [expPeriodFilter, liveAllReport]);

  const filteredExpenses = useMemo(() => {
    const all = appState.expenses || [];
    if (expPeriodFilter === 'all') return all;
    const fromD = firstDayOfMonthIso();
    const toD = todayIso();
    return all.filter((e) => e.expenseDate >= fromD && e.expenseDate <= toD);
  }, [appState.expenses, expPeriodFilter]);

  const filteredExpenseCategoriesSummary = useMemo((): ExpenseCategorySummary[] => {
    const map = new Map<string, ExpenseCategorySummary>();
    for (const ex of filteredExpenses) {
      const cat = String(ex.category || '').trim();
      if (!cat) continue;
      const cur = map.get(cat) || { category: cat, totalAmount: 0, count: 0 };
      cur.totalAmount += Number(ex.amount || 0);
      cur.count += 1;
      map.set(cat, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.totalAmount - a.totalAmount);
  }, [filteredExpenses]);

  const liveComparison = useMemo(() => {
    const grossRevenue =
      expPeriodFilter === 'month'
        ? Number(liveMonthReport?.grandTotalAmount || 0)
        : Number(liveAllReport?.grandTotalAmount || 0);
    const totalExpenses = filteredExpenses.reduce((sum, e) => sum + Number(e.amount || 0), 0);
    const totalSalaries = (appState.employees || []).reduce(
      (sum, emp) => sum + Number(emp.salary || 0),
      0
    );
    const fromD = firstDayOfMonthIso();
    const toD = todayIso();
    const totalAdvances = (appState.hrEntries || []).reduce((sum, entry) => {
      if (entry.kind !== 'advance') return sum;
      if (
        expPeriodFilter === 'month' &&
        (entry.entryDate < fromD || entry.entryDate > toD)
      ) {
        return sum;
      }
      return sum + Number(entry.amount || 0);
    }, 0);
    const totalDeductions = totalExpenses + totalSalaries + totalAdvances;
    const profitBeforeTax = grossRevenue - totalDeductions;
    const taxRate = Number(appState.taxPercent || 0);
    const taxAmount = profitBeforeTax > 0 ? Math.round((profitBeforeTax * taxRate) / 100) : 0;
    const netProfit = profitBeforeTax - taxAmount;
    const maxScale = Math.max(grossRevenue, totalDeductions + taxAmount, 1);
    return {
      grossRevenue,
      totalExpenses,
      totalSalaries,
      totalAdvances,
      totalDeductions,
      profitBeforeTax,
      taxRate,
      taxAmount,
      netProfit,
      maxScale,
    };
  }, [
    expPeriodFilter,
    liveMonthReport,
    liveAllReport,
    filteredExpenses,
    appState.employees,
    appState.hrEntries,
    appState.taxPercent,
  ]);

  /* ==================== Staff Handlers ==================== */
  const handleAddEmployee = async () => {
    const trimmedName = empName.trim();
    if (!trimmedName || !empPass.trim()) {
      return showAlert(t.notice, t.adminWarnEmpFields, 'warn');
    }
    setBusy(true);
    try {
      const next = await api.addEmployee(trimmedName, empPass.trim());
      SoundFX.playOperation();
      setEmpName('');
      setEmpPass('');
      onStateUpdated(next);
      setHrInitialEmpName(trimmedName);
      setShowHrModal(true);
    } catch (err) {
      showAlert(t.error, err instanceof Error ? trError(err.message) : t.errGenericOp, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEmployeeSalary = async (
    empIdOrName: string,
    employeeName: string,
    salary: number
  ) => {
    setBusy(true);
    try {
      const next = await api.updateEmployeeSalary(empIdOrName, salary);
      SoundFX.playOperation();
      onStateUpdated(next);
      showAlert(t.saved, tf('hrSalarySavedMsg', { name: employeeName }), 'success');
    } catch (err) {
      showAlert(t.error, err instanceof Error ? trError(err.message) : t.errGenericOp, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleAddHrEntry = async (payload: {
    employeeName: string;
    kind: HrEntryKind;
    amount: number;
    leaveDays: number;
    fromDate: string;
    toDate: string;
    entryDate: string;
    note: string;
  }): Promise<boolean> => {
    setBusy(true);
    try {
      const next = await api.addHrEntry(payload);
      SoundFX.playOperation();
      onStateUpdated(next);
      showAlert(
        t.saved,
        payload.kind === 'advance' ? t.hrAdvanceSavedMsg : t.hrLeaveSavedMsg,
        'success'
      );
      return true;
    } catch (err) {
      showAlert(t.error, err instanceof Error ? trError(err.message) : t.errGenericOp, 'error');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteHrEntry = async (entryId: string) => {
    setBusy(true);
    try {
      const next = await api.deleteHrEntry(entryId);
      SoundFX.playOperation();
      onStateUpdated(next);
      showAlert(t.deleted, t.hrEntryDeletedMsg, 'success');
    } catch (err) {
      showAlert(t.error, err instanceof Error ? trError(err.message) : t.errGenericOp, 'error');
    } finally {
      setBusy(false);
    }
  };

  /* ==================== Expenses & Tax Handlers ==================== */
  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const chosenCat =
      expCatChoice === '__NEW__' ? expNewCatName.trim() : expCatChoice.trim();
    if (!chosenCat) {
      return showAlert(t.notice, t.expCategoryInputLabel, 'warn');
    }
    const amt = Math.max(0, Number(expAmount || 0));
    if (!Number.isFinite(amt) || amt <= 0) {
      return showAlert(t.notice, t.expAmountLabel, 'warn');
    }
    setBusy(true);
    try {
      const next = await api.addExpense({
        category: chosenCat,
        amount: amt,
        expenseDate: expDate || todayIso(),
        note: expNote.trim(),
      });
      SoundFX.playOperation();
      hasAutoSelectedCategoryRef.current = true;
      setExpCatChoice(chosenCat);
      setExpNewCatName('');
      setExpAmount('');
      setExpNote('');
      onStateUpdated(next);
      showAlert(t.added, t.expAddedMsg, 'success');
    } catch (err) {
      showAlert(t.error, err instanceof Error ? trError(err.message) : t.errGenericOp, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteExpense = async (expenseId: string) => {
    setBusy(true);
    try {
      const next = await api.deleteExpense(expenseId);
      SoundFX.playOperation();
      onStateUpdated(next);
      showAlert(t.deleted, t.expDeletedMsg, 'success');
    } catch (err) {
      showAlert(t.error, err instanceof Error ? trError(err.message) : t.errGenericOp, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveTaxPercent = async () => {
    const parsed = Number(taxPercentInput || 0);
    const cleanTax = Number.isFinite(parsed)
      ? Math.min(100, Math.max(0, Math.round(parsed * 100) / 100))
      : 0;
    setBusy(true);
    try {
      const next = await api.updateTaxPercent(cleanTax);
      SoundFX.playOperation();
      onStateUpdated(next);
      setTaxPercentInput(String(cleanTax));
      if (showReportsModal && repFrom && repTo) {
        const refreshed = await api.getCheckoutReportByRoom(repFrom, repTo);
        setReportData(refreshed);
      }
      showAlert(t.saved, tf('taxSavedMsg', { rate: cleanTax }), 'success');
    } catch (err) {
      showAlert(t.error, err instanceof Error ? trError(err.message) : t.errGenericOp, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEditEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editEmp || !editEmp.name.trim()) {
      return showAlert(t.notice, t.adminWarnEmpName, 'warn');
    }
    setBusy(true);
    try {
      const next = await api.updateEmployee(
        editEmp.idx,
        editEmp.originalName,
        editEmp.name.trim(),
        editEmp.pass.trim()
      );
      SoundFX.playOperation();
      setEditEmp(null);
      onStateUpdated(next);
      showAlert(t.updated, t.adminEmpUpdatedMsg, 'success');
    } catch (err) {
      showAlert(t.error, err instanceof Error ? trError(err.message) : t.errGenericOp, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDeleteEmployee = async () => {
    if (!deleteEmpTarget) return;
    setBusy(true);
    try {
      const next = await api.deleteEmployee(deleteEmpTarget.idx, deleteEmpTarget.name);
      SoundFX.playOperation();
      setDeleteEmpTarget(null);
      onStateUpdated(next);
      showAlert(t.deleted, t.adminEmpDeletedMsg, 'success');
    } catch (err) {
      showAlert(t.error, err instanceof Error ? trError(err.message) : t.errGenericOp, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleChangeAdminPass = async () => {
    if (!currAdminPass.trim() || !newAdminPass.trim()) {
      return showAlert(t.notice, t.adminWarnAdminPasses, 'warn');
    }
    setBusy(true);
    try {
      const res = await api.updateAdminCredentials(currAdminPass.trim(), newAdminPass.trim());
      if (res.token) setAuthToken(res.token);
      setCurrAdminPass('');
      setNewAdminPass('');
      SoundFX.playOperation();
      showAlert(
        t.updated,
        res.message ? trError(res.message) : t.adminPassUpdatedMsg,
        'success'
      );
    } catch (err) {
      showAlert(t.error, err instanceof Error ? trError(err.message) : t.errGenericOp, 'error');
    } finally {
      setBusy(false);
    }
  };

  /* ==================== Room Handlers ==================== */
  const handleAddRoom = async () => {
    if (!roomNumber.trim()) return showAlert(t.notice, t.adminWarnRoomNum, 'warn');
    setBusy(true);
    try {
      const next = await api.addRoom(
        roomNumber.trim().toUpperCase(),
        roomType,
        normalizeBedsFormula(roomBeds, '1'),
        []
      );
      SoundFX.playOperation();
      setRoomNumber('');
      setRoomBeds('1');
      onStateUpdated(next);
      showAlert(t.added, t.adminRoomAddedMsg, 'success');
    } catch (err) {
      showAlert(t.error, err instanceof Error ? trError(err.message) : t.errGenericOp, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleRoomMaintenance = async (rm: RoomData) => {
    const isMaint = String(rm.status || '').trim() === 'تحت الصيانة';
    if (String(rm.status || '').trim() === 'مشغولة') {
      return showAlert(t.notAllowed, t.adminWarnMaintOcc, 'warn');
    }
    setBusy(true);
    try {
      const next = await api.setRoomMaintenance(rm.rowIndex, !isMaint);
      SoundFX.playOperation();
      onStateUpdated(next);
      showAlert(
        t.updated,
        !isMaint
          ? tf('adminRoomMaintOnMsg', { room: rm.number })
          : tf('adminRoomMaintOffMsg', { room: rm.number }),
        'success'
      );
    } catch (err) {
      showAlert(t.error, err instanceof Error ? trError(err.message) : t.errGenericOp, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEditRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editRoom || !editRoom.number.trim()) return;
    setBusy(true);
    try {
      const next = await api.updateRoom(
        editRoom.rowIndex,
        editRoom.number.trim().toUpperCase(),
        editRoom.type,
        normalizeBedsFormula(editRoom.beds, '1'),
        editRoom.images,
        editRoom.status === 'مشغولة' ? undefined : editRoom.isMaintenance
      );
      SoundFX.playOperation();
      setEditRoom(null);
      onStateUpdated(next);
      showAlert(t.updated, t.adminRoomUpdatedMsg, 'success');
    } catch (err) {
      showAlert(t.error, err instanceof Error ? trError(err.message) : t.errGenericOp, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDeleteRoom = async () => {
    if (!deleteRoomTarget) return;
    setBusy(true);
    try {
      const next = await api.deleteRoom(deleteRoomTarget.rowIndex);
      SoundFX.playOperation();
      setDeleteRoomTarget(null);
      onStateUpdated(next);
      showAlert(t.deleted, t.adminRoomDeletedMsg, 'success');
    } catch (err) {
      showAlert(t.error, err instanceof Error ? trError(err.message) : t.errGenericOp, 'error');
    } finally {
      setBusy(false);
    }
  };

  /* ==================== Revenue & Smart Accounting Reports Modal ==================== */
  const handleRunReport = async (fromOverride?: string, toOverride?: string) => {
    const f = fromOverride ?? repFrom;
    const to = toOverride ?? repTo;
    if (!f || !to) return showAlert(t.notice, t.adminWarnDateRange, 'warn');
    setBusy(true);
    try {
      const res = await api.getCheckoutReportByRoom(f, to);
      setReportData(res);
      if (f === firstDayOfMonthIso() && to === todayIso()) {
        setLiveMonthReport(res);
      }
    } catch (err) {
      showAlert(t.error, err instanceof Error ? trError(err.message) : t.errGenericOp, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleOpenReportsModal = (
    tab: 'revenue' | 'employees' | 'expenses_hr' | 'net_profit'
  ) => {
    setReportTab(tab);
    setShowReportsModal(true);
    if (repFrom && repTo) {
      void handleRunReport(repFrom, repTo);
    }
  };

  const handleResetReport = () => {
    const defFrom = firstDayOfMonthIso();
    const defTo = todayIso();
    setRepFrom(defFrom);
    setRepTo(defTo);
    void handleRunReport(defFrom, defTo);
  };

  /* ==================== Immediate Media & Showcase Persistence ==================== */
  const persistSettingsPatch = async (
    patch: Record<string, unknown>,
    successMsg?: string
  ) => {
    setBusy(true);
    try {
      const next = await api.updateHotelSettings({
        hotelName: appState.hotelName,
        hotelPhone: appState.hotelPhone,
        hotelPhone1: appState.hotelPhone1,
        hotelPhone2: appState.hotelPhone2,
        hotelPhone3: appState.hotelPhone3,
        hotelAddress: appState.hotelAddress,
        hotelEmail: appState.hotelEmail,
        hotelMapUrl: appState.hotelMapUrl,
        hotelLocationQr: appState.hotelLocationQr,
        hotelLogo: appState.hotelLogo,
        hotelBarcode: appState.hotelBarcode,
        carouselTexts: appState.carouselTexts,
        carouselImages: appState.carouselImages,
        ...patch,
      });
      SoundFX.playOperation();
      onStateUpdated(next);
      if (successMsg) showAlert(t.saved, successMsg, 'success');
    } catch (err) {
      showAlert(t.error, err instanceof Error ? trError(err.message) : t.errGenericOp, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleLogoFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const b64 = await fileToBase64(file);
    await persistSettingsPatch({ hotelLogo: b64, removeLogo: false }, t.adminLogoUpdatedMsg);
  };

  const handleRemoveLogo = async () => {
    await persistSettingsPatch(
      { hotelLogo: PROGRAM_ICON_URL, removeLogo: true },
      t.adminLogoResetMsg
    );
  };

  const handleCarouselFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    const current = [...(appState.carouselImages || [])];
    const remainingSlots = Math.max(0, 10 - current.length);
    if (remainingSlots === 0) {
      return showAlert(t.maxLimit, t.adminWarnMaxCarouselImg, 'warn');
    }
    const added = await Promise.all(files.slice(0, remainingSlots).map((f) => fileToBase64(f)));
    await persistSettingsPatch(
      { carouselImages: [...current, ...added].slice(0, 10) },
      t.adminCarouselImgAddedMsg
    );
  };

  const handleDeleteCarouselImage = async (idx: number) => {
    const nextImages = (appState.carouselImages || []).filter((_, i) => i !== idx);
    await persistSettingsPatch({ carouselImages: nextImages });
  };

  const handleAddCarouselText = async () => {
    const txt = newCarouselText.trim();
    if (!txt) return;
    if ((appState.carouselTexts || []).length >= 10) {
      return showAlert(t.maxLimit, t.adminWarnMaxCarouselTxt, 'warn');
    }
    setNewCarouselText('');
    await persistSettingsPatch({ carouselTexts: [...(appState.carouselTexts || []), txt] });
  };

  const handleSaveCarouselTextAt = async (idx: number) => {
    const updated = editableTexts.map((txt) => txt.trim()).filter(Boolean);
    if (!editableTexts[idx]?.trim()) return;
    await persistSettingsPatch({ carouselTexts: updated }, t.adminPhraseUpdatedMsg);
  };

  const handleDeleteCarouselText = async (idx: number) => {
    const nextTexts = (appState.carouselTexts || []).filter((_, i) => i !== idx);
    await persistSettingsPatch({ carouselTexts: nextTexts });
  };

  const selectedMediaRoom =
    appState.rooms.find((r) => r.rowIndex === mediaRoomRowIndex) || appState.rooms[0] || null;

  const handleRoomPhotosSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!selectedMediaRoom || files.length === 0) return;
    const existing = selectedMediaRoom.images || [];
    const remaining = Math.max(0, 5 - existing.length);
    if (remaining === 0) {
      return showAlert(t.maxLimit, t.adminWarnMaxRoomImg, 'warn');
    }
    const added = await Promise.all(files.slice(0, remaining).map((f) => fileToBase64(f)));
    setBusy(true);
    try {
      const next = await api.updateRoom(
        selectedMediaRoom.rowIndex,
        selectedMediaRoom.number,
        selectedMediaRoom.type,
        selectedMediaRoom.beds,
        [...existing, ...added].slice(0, 5),
        selectedMediaRoom.status === 'مشغولة'
          ? undefined
          : selectedMediaRoom.status === 'تحت الصيانة'
      );
      SoundFX.playOperation();
      onStateUpdated(next);
      showAlert(
        t.added,
        tf('adminRoomPhotosAddedMsg', { room: selectedMediaRoom.number }),
        'success'
      );
    } catch (err) {
      showAlert(t.error, err instanceof Error ? trError(err.message) : t.errGenericOp, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteRoomPhoto = async (imgIdx: number) => {
    if (!selectedMediaRoom) return;
    const nextImgs = (selectedMediaRoom.images || []).filter((_, i) => i !== imgIdx);
    setBusy(true);
    try {
      const next = await api.updateRoom(
        selectedMediaRoom.rowIndex,
        selectedMediaRoom.number,
        selectedMediaRoom.type,
        selectedMediaRoom.beds,
        nextImgs,
        selectedMediaRoom.status === 'مشغولة'
          ? undefined
          : selectedMediaRoom.status === 'تحت الصيانة'
      );
      SoundFX.playOperation();
      onStateUpdated(next);
    } catch (err) {
      showAlert(t.error, err instanceof Error ? trError(err.message) : t.errGenericOp, 'error');
    } finally {
      setBusy(false);
    }
  };

  /* ==================== Location & Contact ==================== */
  const handleDetectCurrentGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      return showAlert(t.notice, t.adminWarnNoGeo, 'warn');
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude.toFixed(6);
        const lng = pos.coords.longitude.toFixed(6);
        setHotelMapUrl(`https://www.google.com/maps/search/?api=1&query=${lat},${lng}`);
        showAlert(t.adminGpsCapturedTitle, t.adminGpsCapturedMsg, 'success');
      },
      () => {
        showAlert(t.adminGpsFailTitle, t.adminGpsFailMsg, 'warn');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleSaveLocation = async () => {
    const raw = hotelMapUrl.trim();
    if (!raw) {
      await persistSettingsPatch(
        { hotelMapUrl: '', hotelLocationQr: '', clearLocation: true },
        t.adminLocationRemovedMsg
      );
      return;
    }
    const clean = normalizeMapUrl(raw);
    if (!clean) {
      return showAlert(t.adminInvalidMapTitle, t.adminInvalidMapMsg, 'warn');
    }
    const qr = generateQrPngDataUrl(clean, 240, { icon: 'location' });
    await persistSettingsPatch(
      { hotelMapUrl: clean, hotelLocationQr: qr, clearLocation: false },
      t.adminLocationSavedMsg
    );
  };

  const handleSaveContact = async () => {
    if (!hotelName.trim()) {
      return showAlert(t.notice, t.adminWarnHotelName, 'warn');
    }
    await persistSettingsPatch(
      {
        hotelName: hotelName.trim(),
        hotelPhone: hotelPhone.trim(),
        hotelPhone1: hotelPhone1.trim(),
        hotelPhone2: hotelPhone2.trim(),
        hotelPhone3: hotelPhone3.trim(),
        hotelAddress: hotelAddress.trim(),
        hotelEmail: hotelEmail.trim(),
      },
      t.adminContactSavedMsg
    );
  };

  const hasCustomLogo = Boolean(
    appState.hasCustomLogo ||
      (appState.hotelLogo &&
        appState.hotelLogo !== PROGRAM_ICON_URL &&
        appState.hotelLogo !== '/pwa-192x192.png' &&
        appState.hotelLogo !== 'https://i.imgur.com/vunp4Ja.jpeg')
  );
  const candidateMapUrl = appState.hotelMapUrl || normalizedMapPreviewUrl || '';
  const effectiveMapLink = isSafeHttpUrl(candidateMapUrl) ? candidateMapUrl : '';

  const hotelUniqueUrl = useMemo(() => {
    const raw = String(appState.appWebUrl || '').trim();
    if (raw) return raw;
    if (typeof window === 'undefined') return '';
    if (appState.hotelId) {
      return `${window.location.origin}/?hotel=${encodeURIComponent(appState.hotelId)}`;
    }
    return window.location.origin;
  }, [appState.appWebUrl, appState.hotelId]);

  const autoGeneratedLinkQr = useMemo(() => {
    if (!hotelUniqueUrl) return '';
    return generateQrPngDataUrl(hotelUniqueUrl, 360, { icon: 'link' });
  }, [hotelUniqueUrl]);

  const effectiveBarcodePreview = autoGeneratedLinkQr || appState.hotelBarcode || '';

  const licenseActive = appState.licenseActive ?? appState.isActivated ?? true;
  const licenseExpiryDate = String(appState.licenseExpiryDate || '').trim();
  const licenseExpiredByDate = Boolean(
    licenseExpiryDate &&
      !Number.isNaN(new Date(`${licenseExpiryDate}T23:59:59.999`).getTime()) &&
      Date.now() > new Date(`${licenseExpiryDate}T23:59:59.999`).getTime()
  );
  const licenseRemainingDays = useMemo(() => {
    if (!licenseActive || !licenseExpiryDate || licenseExpiredByDate) return null;
    const targetMs = new Date(`${licenseExpiryDate}T23:59:59.999`).getTime();
    if (Number.isNaN(targetMs)) return null;
    return Math.max(0, Math.ceil((targetMs - Date.now()) / 86400000));
  }, [licenseActive, licenseExpiryDate, licenseExpiredByDate]);

  const licenseStatusText = !licenseActive
    ? t.devStatusStopped
    : !licenseExpiryDate
      ? t.devStatusOpen
      : licenseExpiredByDate
        ? tf('devStatusExpired', { date: licenseExpiryDate })
        : tf('devStatusActiveUntil', { date: licenseExpiryDate });

  const licenseDotClass = !licenseActive
    ? 'bg-rose-500'
    : licenseExpiredByDate
      ? 'bg-amber-500'
      : 'bg-emerald-500';
  const licenseTextClass = !licenseActive
    ? 'text-rose-600 dark:text-rose-400'
    : licenseExpiredByDate
      ? 'text-amber-600 dark:text-amber-400'
      : 'text-emerald-600 dark:text-emerald-400';

  const handleCopyHotelLink = async () => {
    if (!hotelUniqueUrl) return;
    try {
      await navigator.clipboard.writeText(hotelUniqueUrl);
      SoundFX.playOperation();
      showAlert(t.copied, t.adminCopyLinkMsg, 'success');
    } catch {
      showAlert(t.notice, t.adminCopyManualMsg, 'info');
    }
  };

  const handleGenerateLinkBarcode = async () => {
    if (!autoGeneratedLinkQr) {
      return showAlert(t.notice, t.adminQrGenErr, 'warn');
    }
    await persistSettingsPatch(
      { hotelBarcode: autoGeneratedLinkQr, removeBarcode: false },
      t.adminQrSavedMsg
    );
  };

  const handleDownloadBarcode = () => {
    if (!effectiveBarcodePreview) return;
    const link = document.createElement('a');
    link.href = effectiveBarcodePreview;
    link.download = `hotel-qr-${appState.hotelId || 'barcode'}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-5 py-4 space-y-5">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--theme-border-soft)]">
        <div className="flex items-center gap-3">
          <ProgramIconImg
            brand={brand}
            className="w-10 h-10 rounded-xl object-contain shrink-0 border border-[var(--theme-border-soft)] bg-[#0f172a]/90 p-0.5 shadow-xs"
          />
          <div>
            <h4 className="text-xl font-extrabold mb-0.5">{t.adminHeaderTitle}</h4>
            <div className="text-xs font-semibold text-[var(--theme-text-muted)]">
              {appState.hotelName || t.adminControlFallback}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <ThemeSwitcherButton theme={theme} onChange={onThemeChange} />
          <button
            type="button"
            onClick={() => setShowFirebaseData(true)}
            className="btn-grad-info px-4 py-2 min-h-[40px] text-xs whitespace-nowrap"
          >
            <Database className="w-4 h-4" />
            <span>{t.adminFirebaseDataBtn}</span>
          </button>
          <button
            type="button"
            onClick={onGoToDashboard}
            className="btn-grad-success px-4 py-2 min-h-[40px] text-xs whitespace-nowrap"
          >
            <LayoutGrid className="w-4 h-4" />
            <span>{t.adminBackToRoomsBtn}</span>
          </button>
        </div>
      </div>

      {/* Row 1: Employees & Rooms */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        {/* Employees Card */}
        <section className="card-custom p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 pb-3 mb-3.5 border-b border-[var(--theme-border-soft)]">
              <h5 className="font-extrabold text-[var(--theme-accent-primary)] text-base mb-0">
                {t.adminEmployeesTitle}
              </h5>
              <span className="text-xs font-bold font-mono-nums text-[var(--theme-text-muted)] tabular-nums">
                {appState.employees.length}
              </span>
            </div>
            <div className="grid grid-cols-12 gap-2 mb-3">
              <input
                type="text"
                value={empName}
                onChange={(e) => setEmpName(e.target.value)}
                placeholder={t.adminEmpNamePh}
                className="hotel-input col-span-6 px-3 py-2 text-sm"
              />
              <input
                type="text"
                value={empPass}
                onChange={(e) => setEmpPass(e.target.value)}
                placeholder={t.adminEmpPassPh}
                className="hotel-input col-span-4 px-3 py-2 text-sm"
              />
              <button
                type="button"
                disabled={busy}
                onClick={handleAddEmployee}
                className="btn-grad-primary col-span-2 min-h-[40px] text-base"
              >
                +
              </button>
            </div>

            <div className="divide-y divide-[var(--theme-border-soft)] mb-3">
              {appState.employees.length === 0 ? (
                <div className="py-3 text-center text-xs text-[var(--theme-text-muted)]">
                  {t.adminNoEmployees}
                </div>
              ) : (
                appState.employees.map((emp, idx) => (
                  <div key={emp.name} className="flex items-center justify-between py-2.5 gap-2 text-sm">
                    <div className="min-w-0">
                      <span className="font-bold">{emp.name}</span>
                      {Number(emp.salary || 0) > 0 && (
                        <span className="ms-2 text-[11px] font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                          ({Number(emp.salary || 0).toLocaleString()} {t.currencyIqd})
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setEditEmp({ idx, originalName: emp.name, name: emp.name, pass: '' })
                        }
                        className="btn-grad-warning px-3 py-1.5 text-xs rounded-lg"
                      >
                        {t.edit}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteEmpTarget({ idx, name: emp.name })}
                        className="btn-grad-danger px-3 py-1.5 text-xs rounded-lg"
                      >
                        {t.delete}
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setHrInitialEmpName(undefined);
                setShowHrModal(true);
              }}
              className="btn-grad-secondary w-full py-2 mb-3 text-xs"
            >
              <Wallet className="w-4 h-4" />
              <span>{t.adminHrSheetBtn}</span>
            </button>
          </div>

          <div className="border-t border-[var(--theme-border-soft)] pt-3 mt-auto space-y-2.5">
            <h6 className="font-bold text-sm mb-2">{t.adminChangeAdminPassTitle}</h6>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-bold mb-1">{t.adminCurrPassLabel}</label>
                <input
                  type="password"
                  value={currAdminPass}
                  onChange={(e) => setCurrAdminPass(e.target.value)}
                  placeholder={t.adminCurrPassLabel}
                  className="hotel-input w-full px-3 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">{t.adminNewPassLabel}</label>
                <input
                  type="password"
                  value={newAdminPass}
                  onChange={(e) => setNewAdminPass(e.target.value)}
                  placeholder={t.adminNewPassLabel}
                  className="hotel-input w-full px-3 py-1.5 text-sm"
                />
              </div>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={handleChangeAdminPass}
              className="btn-grad-secondary w-full py-2 text-xs"
            >
              {t.adminUpdateAdminPassBtn}
            </button>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
              <button
                type="button"
                onClick={() => handleOpenReportsModal('revenue')}
                className="btn-grad-primary w-full py-2.5 text-xs"
              >
                <BarChart3 className="w-4 h-4 shrink-0" />
                <span>{t.adminRevenueReportBtn}</span>
              </button>
              <button
                type="button"
                onClick={() => handleOpenReportsModal('employees')}
                className="btn-grad-info w-full py-2.5 text-xs"
              >
                <Users className="w-4 h-4 shrink-0" />
                <span>{t.adminEmpProfitsBtn}</span>
              </button>
              <button
                type="button"
                onClick={() => handleOpenReportsModal('net_profit')}
                className="btn-grad-success w-full py-2.5 text-xs"
              >
                <Calculator className="w-4 h-4 shrink-0" />
                <span>{t.adminNetProfitBtn}</span>
              </button>
            </div>
          </div>
        </section>

        {/* Rooms Card */}
        <section className="card-custom p-5 flex flex-col">
          <div className="flex items-center justify-between gap-2 pb-3 mb-3.5 border-b border-[var(--theme-border-soft)]">
            <h5 className="font-extrabold text-[var(--theme-accent-primary)] text-base mb-0">
              {t.adminRoomsMgmtTitle}
            </h5>
            <span className="text-xs font-bold font-mono-nums text-[var(--theme-text-muted)] tabular-nums">
              {appState.rooms.length}
            </span>
          </div>
          <div className="grid grid-cols-12 gap-2 mb-3">
            <input
              type="text"
              value={roomNumber}
              onChange={(e) => setRoomNumber(e.target.value.toUpperCase())}
              placeholder="R101"
              className="hotel-input col-span-4 px-3 py-2 text-sm uppercase"
            />
            <select
              value={roomType}
              onChange={(e) => setRoomType(e.target.value as RoomType)}
              className="hotel-select col-span-4 px-2 py-2 text-sm"
            >
              {ROOM_TYPES.map((rt) => (
                <option key={rt} value={rt}>
                  {trType(rt)}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={roomBeds}
              onChange={(e) => setRoomBeds(e.target.value)}
              placeholder={t.adminBedsPlaceholder}
              className="hotel-input col-span-2 px-2 py-2 text-sm text-center tabular-nums"
            />
            <button
              type="button"
              disabled={busy}
              onClick={handleAddRoom}
              className="btn-grad-primary col-span-2 min-h-[40px] text-base"
            >
              +
            </button>
          </div>

          <div className="overflow-y-auto max-h-[340px] border border-[var(--theme-border-soft)] rounded-xl">
            <table className="w-full text-center text-xs">
              <thead className="bg-[var(--theme-surface-light)] border-b border-[var(--theme-border-soft)] sticky top-0 font-extrabold">
                <tr>
                  <th className="py-2 px-1.5">{t.adminColNum}</th>
                  <th className="py-2 px-1.5">{t.adminColType}</th>
                  <th className="py-2 px-1.5">{t.adminColBeds}</th>
                  <th className="py-2 px-1.5">{t.adminColStatus}</th>
                  <th className="py-2 px-1.5">{t.adminColAction}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--theme-border-soft)]">
                {appState.rooms.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-[var(--theme-text-muted)]">
                      {t.adminNoRoomsAdded}
                    </td>
                  </tr>
                ) : (
                  appState.rooms.map((rm) => {
                    const st = String(rm.status || 'متاحة').trim();
                    const isMaint = st === 'تحت الصيانة';
                    const isOcc = st === 'مشغولة';
                    const isClean = st === 'تحت التنظيف';
                    const dotCls = isMaint
                      ? 'bg-slate-500'
                      : isClean
                        ? 'bg-sky-500'
                        : isOcc
                          ? 'bg-rose-500'
                          : 'bg-emerald-500';
                    const txtCls = isMaint
                      ? 'text-slate-600 dark:text-slate-300'
                      : isClean
                        ? 'text-sky-700 dark:text-sky-300'
                        : isOcc
                          ? 'text-rose-700 dark:text-rose-300'
                          : 'text-emerald-700 dark:text-emerald-300';

                    return (
                      <tr key={rm.id} className="hover:bg-black/[0.02] dark:hover:bg-white/[0.03] transition-colors">
                        <td className="py-2 px-1.5 font-extrabold font-mono-nums">{rm.number}</td>
                        <td className="py-2 px-1.5">{trType(rm.type)}</td>
                        <td className="py-2 px-1.5 tabular-nums">{rm.beds}</td>
                        <td className="py-2 px-1.5">
                          <span className={`inline-flex items-center gap-1.5 text-[11px] font-bold ${txtCls}`}>
                            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotCls}`} />
                            <span>{trStatus(st)}</span>
                          </span>
                        </td>
                        <td className="py-2 px-1.5">
                          <div className="flex items-center justify-center gap-1 flex-wrap">
                            <button
                              type="button"
                              disabled={busy || isOcc}
                              onClick={() => handleToggleRoomMaintenance(rm)}
                              className={`px-2 py-1 rounded-md text-[10px] font-bold cursor-pointer disabled:opacity-45 ${
                                isMaint ? 'btn-grad-success' : 'btn-grad-secondary'
                              }`}
                            >
                              {isMaint ? t.adminMaintActivate : t.adminMaintSet}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setEditRoom({
                                  rowIndex: rm.rowIndex,
                                  number: rm.number,
                                  type: (ROOM_TYPES.includes(rm.type as RoomType)
                                    ? rm.type
                                    : 'مفردة') as RoomType,
                                  beds: rm.beds,
                                  status: st,
                                  isMaintenance: isMaint,
                                  images: rm.images || [],
                                })
                              }
                              className="btn-grad-warning px-2 py-1 rounded-md text-[10px]"
                            >
                              {t.edit}
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteRoomTarget(rm)}
                              className="btn-grad-danger px-2 py-1 rounded-md text-[10px]"
                            >
                              {t.delete}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Row 1.5: Expenses Management & Live Financial Comparison */}
      <section className="card-custom p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--theme-border-soft)]">
          <div className="flex items-center gap-2">
            <Receipt className="w-5 h-5 text-[var(--theme-accent-primary)] shrink-0" />
            <h5 className="font-extrabold text-[var(--theme-accent-primary)] text-base mb-0">
              {t.expSectionTitle}
            </h5>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="inline-flex rounded-xl border border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)] p-0.5 text-xs font-bold">
              <button
                type="button"
                onClick={() => setExpPeriodFilter('month')}
                className={`px-3 py-1.5 rounded-lg cursor-pointer transition ${
                  expPeriodFilter === 'month'
                    ? 'btn-grad-primary text-white shadow-xs'
                    : 'text-[var(--theme-text-muted)]'
                }`}
              >
                {t.expPeriodThisMonth}
              </button>
              <button
                type="button"
                onClick={() => setExpPeriodFilter('all')}
                className={`px-3 py-1.5 rounded-lg cursor-pointer transition ${
                  expPeriodFilter === 'all'
                    ? 'btn-grad-primary text-white shadow-xs'
                    : 'text-[var(--theme-text-muted)]'
                }`}
              >
                {t.expPeriodAll}
              </button>
            </div>

            <button
              type="button"
              onClick={() => handleOpenReportsModal('net_profit')}
              className="btn-grad-success px-3.5 py-2 text-xs"
            >
              <TrendingUp className="w-3.5 h-3.5" />
              <span>{t.adminTabNetProfit}</span>
            </button>
          </div>
        </div>

        {/* Add Expense Form with Dynamic Category Listbox */}
        <form
          onSubmit={handleAddExpense}
          className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end p-3.5 rounded-xl border border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)]"
        >
          <div className={expCatChoice === '__NEW__' ? 'sm:col-span-3' : 'sm:col-span-4'}>
            <label className="block text-[11px] font-bold text-[var(--theme-text-muted)] mb-1">
              {t.expSelectCategoryLabel}
            </label>
            <select
              value={expCatChoice}
              onChange={(e) => setExpCatChoice(e.target.value)}
              className="hotel-select w-full px-2.5 py-2 text-xs sm:text-sm font-bold"
            >
              {expenseCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
              <option value="__NEW__">{t.expNewCategoryOption}</option>
            </select>
          </div>

          {expCatChoice === '__NEW__' && (
            <div className="sm:col-span-3">
              <label className="block text-[11px] font-bold text-[var(--theme-text-muted)] mb-1">
                {t.expCategoryInputLabel}
              </label>
              <input
                type="text"
                value={expNewCatName}
                onChange={(e) => setExpNewCatName(e.target.value)}
                placeholder={t.expCategoryPh}
                className="hotel-input w-full px-2.5 py-2 text-xs sm:text-sm"
              />
            </div>
          )}

          <div className="sm:col-span-2">
            <label className="block text-[11px] font-bold text-[var(--theme-text-muted)] mb-1">
              {t.expAmountLabel}
            </label>
            <input
              type="number"
              min={1}
              step={500}
              value={expAmount}
              onChange={(e) => setExpAmount(e.target.value)}
              placeholder="0"
              className="hotel-input w-full px-2.5 py-2 text-xs sm:text-sm font-bold tabular-nums"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-[11px] font-bold text-[var(--theme-text-muted)] mb-1">
              {t.expDateLabel}
            </label>
            <input
              type="date"
              value={expDate}
              onChange={(e) => setExpDate(e.target.value)}
              className="hotel-input w-full px-2.5 py-2 text-xs font-semibold tabular-nums"
            />
          </div>

          <div className={expCatChoice === '__NEW__' ? 'sm:col-span-2' : 'sm:col-span-2'}>
            <label className="block text-[11px] font-bold text-[var(--theme-text-muted)] mb-1">
              {t.expNoteLabel}
            </label>
            <input
              type="text"
              value={expNote}
              onChange={(e) => setExpNote(e.target.value)}
              placeholder={t.expNotePh}
              className="hotel-input w-full px-2.5 py-2 text-xs sm:text-sm"
            />
          </div>

          <div className={expCatChoice === '__NEW__' ? 'sm:col-span-12 flex justify-end' : 'sm:col-span-2'}>
            <button
              type="submit"
              disabled={busy}
              className="btn-grad-primary w-full sm:w-auto px-5 py-2 min-h-[38px] text-xs font-extrabold whitespace-nowrap"
            >
              + {t.expAddBtn}
            </button>
          </div>
        </form>

        {/* Live Financial Comparison Strip (Revenues vs Expenses, Salaries, Advances, Tax & Net Profit) */}
        <div className="rounded-xl border border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)] overflow-hidden">
          <div className="grid grid-cols-2 md:grid-cols-6 divide-y md:divide-y-0 md:divide-x divide-x-reverse divide-[var(--theme-border-soft)] text-center">
            <div className="p-3">
              <div className="text-[11px] font-bold text-[var(--theme-text-muted)]">
                {t.acctGrossRevenue}
              </div>
              <div className="text-sm sm:text-base font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
                {liveComparison.grossRevenue.toLocaleString()} {t.currencyIqd}
              </div>
            </div>
            <div className="p-3">
              <div className="text-[11px] font-bold text-[var(--theme-text-muted)]">
                {t.acctTotalExpenses}
              </div>
              <div className="text-sm sm:text-base font-extrabold text-rose-600 dark:text-rose-400 tabular-nums mt-0.5">
                {liveComparison.totalExpenses.toLocaleString()} {t.currencyIqd}
              </div>
            </div>
            <div className="p-3">
              <div className="text-[11px] font-bold text-[var(--theme-text-muted)]">
                {t.acctTotalSalaries}
              </div>
              <div className="text-sm sm:text-base font-extrabold text-orange-600 dark:text-orange-400 tabular-nums mt-0.5">
                {liveComparison.totalSalaries.toLocaleString()} {t.currencyIqd}
              </div>
            </div>
            <div className="p-3">
              <div className="text-[11px] font-bold text-[var(--theme-text-muted)]">
                {t.acctTotalAdvances}
              </div>
              <div className="text-sm sm:text-base font-extrabold text-amber-600 dark:text-amber-400 tabular-nums mt-0.5">
                {liveComparison.totalAdvances.toLocaleString()} {t.currencyIqd}
              </div>
            </div>
            <div className="p-3">
              <div className="text-[11px] font-bold text-[var(--theme-text-muted)]">
                {tf('acctTaxDeducted', { rate: liveComparison.taxRate })}
              </div>
              <div className="text-sm sm:text-base font-extrabold text-slate-700 dark:text-slate-300 tabular-nums mt-0.5">
                {liveComparison.taxAmount.toLocaleString()} {t.currencyIqd}
              </div>
            </div>
            <div className="p-3 bg-black/[0.02] dark:bg-white/[0.03]">
              <div className="text-[11px] font-bold text-[var(--theme-text-muted)]">
                {t.acctFinalNetProfit}
              </div>
              <div
                className={`text-sm sm:text-base font-extrabold tabular-nums mt-0.5 ${
                  liveComparison.netProfit >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {liveComparison.netProfit.toLocaleString()} {t.currencyIqd}
              </div>
            </div>
          </div>

          {/* Visual Proportion Bar */}
          <div className="px-4 py-2.5 border-t border-[var(--theme-border-soft)] bg-[var(--app-surface)] space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-bold text-[var(--theme-text-muted)]">
              <span>{t.acctComparisonTitle}</span>
              <span className="tabular-nums">
                {t.acctGrossRevenue}: {liveComparison.grossRevenue.toLocaleString()} vs{' '}
                {t.acctTotalDeductions}:{' '}
                {(liveComparison.totalDeductions + liveComparison.taxAmount).toLocaleString()}{' '}
                {t.currencyIqd}
              </span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden flex">
              {liveComparison.totalExpenses > 0 && (
                <div
                  style={{
                    width: `${Math.min(100, (liveComparison.totalExpenses / liveComparison.maxScale) * 100)}%`,
                  }}
                  className="bg-rose-500 h-full"
                  title={t.acctTotalExpenses}
                />
              )}
              {liveComparison.totalSalaries > 0 && (
                <div
                  style={{
                    width: `${Math.min(100, (liveComparison.totalSalaries / liveComparison.maxScale) * 100)}%`,
                  }}
                  className="bg-orange-500 h-full"
                  title={t.acctTotalSalaries}
                />
              )}
              {liveComparison.totalAdvances > 0 && (
                <div
                  style={{
                    width: `${Math.min(100, (liveComparison.totalAdvances / liveComparison.maxScale) * 100)}%`,
                  }}
                  className="bg-amber-500 h-full"
                  title={t.acctTotalAdvances}
                />
              )}
              {liveComparison.taxAmount > 0 && (
                <div
                  style={{
                    width: `${Math.min(100, (liveComparison.taxAmount / liveComparison.maxScale) * 100)}%`,
                  }}
                  className="bg-slate-500 h-full"
                  title={tf('acctTaxDeducted', { rate: liveComparison.taxRate })}
                />
              )}
              {liveComparison.netProfit > 0 && (
                <div
                  style={{
                    width: `${Math.min(100, (liveComparison.netProfit / liveComparison.maxScale) * 100)}%`,
                  }}
                  className="bg-emerald-500 h-full"
                  title={t.acctFinalNetProfit}
                />
              )}
            </div>
          </div>
        </div>

        {/* Category Breakdown & Scrollable Expenses Log */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-4 rounded-xl border border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)] p-3.5 space-y-2.5">
            <h6 className="font-extrabold text-xs text-[var(--theme-text-main)] mb-0">
              {t.expCategoriesSummaryTitle}
            </h6>
            {filteredExpenseCategoriesSummary.length === 0 ? (
              <div className="py-6 text-center text-xs text-[var(--theme-text-muted)]">
                {t.expNoExpenses}
              </div>
            ) : (
              <div className="space-y-2">
                {filteredExpenseCategoriesSummary.map((cat) => {
                  const pct =
                    liveComparison.totalExpenses > 0
                      ? Math.round((cat.totalAmount / liveComparison.totalExpenses) * 100)
                      : 0;
                  return (
                    <div key={cat.category} className="space-y-1">
                      <div className="flex items-center justify-between text-xs gap-2">
                        <button
                          type="button"
                          onClick={() => setExpCatChoice(cat.category)}
                          className="font-bold text-start hover:text-[var(--theme-accent-primary)] cursor-pointer truncate"
                        >
                          {cat.category} ({cat.count})
                        </button>
                        <span className="font-extrabold tabular-nums shrink-0">
                          {cat.totalAmount.toLocaleString()} {t.currencyIqd} ({pct}%)
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                        <div
                          style={{ width: `${pct}%` }}
                          className="h-full bg-[var(--theme-accent-primary)] rounded-full"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="lg:col-span-8 space-y-2">
            <div className="flex items-center justify-between">
              <h6 className="font-extrabold text-xs text-[var(--theme-text-main)] mb-0">
                {tf('expListTitle', { count: filteredExpenses.length })}
              </h6>
            </div>
            <div className="overflow-x-auto max-h-[250px] overflow-y-auto rounded-xl border border-[var(--theme-border-soft)] bg-[var(--app-surface)]">
              <table className="w-full text-center text-xs">
                <thead className="bg-[var(--theme-surface-light)] border-b border-[var(--theme-border-soft)] sticky top-0 font-extrabold">
                  <tr>
                    <th className="py-2 px-2.5 text-start">{t.expSelectCategoryLabel}</th>
                    <th className="py-2 px-2.5">{t.printColAmount}</th>
                    <th className="py-2 px-2.5">{t.expDateLabel}</th>
                    <th className="py-2 px-2.5 text-start">{t.expNoteLabel}</th>
                    <th className="py-2 px-2.5">{t.adminColAction}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--theme-border-soft)]">
                  {filteredExpenses.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-[var(--theme-text-muted)]">
                        {t.expNoExpenses}
                      </td>
                    </tr>
                  ) : (
                    filteredExpenses.map((ex) => (
                      <tr
                        key={ex.id}
                        className="hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
                      >
                        <td className="py-2 px-2.5 text-start font-bold">{ex.category}</td>
                        <td className="py-2 px-2.5 tabular-nums font-extrabold text-rose-600 dark:text-rose-400">
                          {Number(ex.amount || 0).toLocaleString()} {t.currencyIqd}
                        </td>
                        <td className="py-2 px-2.5 tabular-nums text-[var(--theme-text-muted)]">
                          {ex.expenseDate}
                        </td>
                        <td className="py-2 px-2.5 text-start max-w-[220px] truncate">
                          {ex.note || '—'}
                        </td>
                        <td className="py-2 px-2.5">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleDeleteExpense(ex.id)}
                            className="btn-grad-danger p-1.5 rounded-md"
                            aria-label={t.delete}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      {/* Row 2: Media, Branding & QR */}
      <section className="card-custom p-5 space-y-4">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--theme-border-soft)]">
          <h5 className="font-extrabold text-[var(--theme-accent-primary)] text-base mb-0">
            {t.adminMediaSectionTitle}
          </h5>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {/* Col 1: Hotel Logo + Hotel Barcode */}
          <div className="hotel-subtle-box p-3.5 flex flex-col justify-between gap-3">
            <div>
              <div className="flex justify-between items-center mb-2">
                <h6 className="font-bold text-sm mb-0">{t.adminLogoTitle}</h6>
                <span
                  className={`text-[11px] font-bold ${
                    hasCustomLogo ? 'text-emerald-600 dark:text-emerald-400' : 'text-[var(--theme-text-muted)]'
                  }`}
                >
                  {hasCustomLogo ? t.adminLogoCustom : t.adminLogoDefault}
                </span>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-2 mb-2 min-h-[92px] flex items-center justify-center">
                <HotelLogo
                  src={getEffectiveLogoSrc(brand)}
                  alt={t.publicLogoAlt}
                  className="max-h-[80px] max-w-full rounded-lg"
                />
              </div>
              <div className="flex gap-2">
                <input
                  ref={logoFileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleLogoFileSelected}
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => logoFileRef.current?.click()}
                  className="btn-grad-primary flex-1 py-1.5 text-xs"
                >
                  {t.adminChooseLogoBtn}
                </button>
                <button
                  type="button"
                  disabled={busy || !hasCustomLogo}
                  onClick={handleRemoveLogo}
                  className="btn-grad-danger px-3 py-1.5 text-xs disabled:opacity-45"
                >
                  {t.remove}
                </button>
              </div>
            </div>

            <div className="border-t border-[var(--theme-border-soft)] pt-3">
              <div className="flex justify-between items-center mb-2">
                <h6 className="font-bold text-sm mb-0">{t.adminHotelQrTitle}</h6>
                <span
                  className={`text-[11px] font-bold ${
                    effectiveBarcodePreview
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-[var(--theme-text-muted)]'
                  }`}
                >
                  {appState.hotelBarcode
                    ? t.adminQrSavedBadge
                    : effectiveBarcodePreview
                      ? t.adminQrAutoBadge
                      : t.adminQrNoneBadge}
                </span>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-2 mb-2 min-h-[110px] flex items-center justify-center">
                {effectiveBarcodePreview ? (
                  <img
                    src={effectiveBarcodePreview}
                    alt={t.printHotelBarcodeAlt}
                    className="max-h-[96px] max-w-full object-contain rounded-lg"
                  />
                ) : (
                  <span className="text-xs text-slate-400">{t.adminNoQrText}</span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  disabled={busy || !autoGeneratedLinkQr}
                  onClick={handleGenerateLinkBarcode}
                  className="btn-grad-success py-1.5 text-xs disabled:opacity-45"
                >
                  <QrCode className="w-3.5 h-3.5" />
                  <span>{t.adminQrGenerateSaveBtn}</span>
                </button>
                <button
                  type="button"
                  disabled={!effectiveBarcodePreview}
                  onClick={handleDownloadBarcode}
                  className="btn-grad-info py-1.5 text-xs disabled:opacity-45"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{t.adminQrDownloadPngBtn}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Col 2: Showcase Carousel Images (0 / 10) */}
          <div className="hotel-subtle-box p-3.5 flex flex-col justify-between">
            <div>
              <div className="flex justify-between items-center mb-2">
                <h6 className="font-bold text-sm mb-0">{t.adminCarouselImagesTitle}</h6>
                <span className="text-xs font-bold font-mono-nums text-[var(--theme-text-muted)] tabular-nums">
                  {appState.carouselImages.length} / 10
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 mb-3 max-h-[240px] overflow-y-auto">
                {appState.carouselImages.length === 0 ? (
                  <div className="col-span-2 py-8 text-center text-xs text-[var(--theme-text-muted)]">
                    {t.adminNoCarouselImages}
                  </div>
                ) : (
                  appState.carouselImages.map((src, idx) => (
                    <div
                      key={idx}
                      className="relative h-20 rounded-lg overflow-hidden border border-[var(--theme-border-soft)] bg-slate-900"
                    >
                      <img src={src} alt="" className="w-full h-full object-cover" />
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleDeleteCarouselImage(idx)}
                        className="absolute top-1 end-1 w-5 h-5 rounded-full bg-rose-600 text-white text-xs font-extrabold flex items-center justify-center cursor-pointer"
                        aria-label={t.adminDeletePhotoAria}
                      >
                        ×
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
            <div>
              <input
                ref={carouselFileRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={handleCarouselFilesSelected}
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => carouselFileRef.current?.click()}
                className="btn-grad-success w-full py-2 text-xs"
              >
                {t.adminAddPhotosBtn}
              </button>
            </div>
          </div>

          {/* Col 3: Showcase Phrases (0 / 10) */}
          <div className="hotel-subtle-box p-3.5 flex flex-col justify-between">
            <div>
              <div className="flex justify-between items-center mb-2">
                <h6 className="font-bold text-sm mb-0">{t.adminCarouselTextsTitle}</h6>
                <span className="text-xs font-bold font-mono-nums text-[var(--theme-text-muted)] tabular-nums">
                  {appState.carouselTexts.length} / 10
                </span>
              </div>
              <div className="flex gap-1.5 mb-2">
                <input
                  type="text"
                  maxLength={160}
                  value={newCarouselText}
                  onChange={(e) => setNewCarouselText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddCarouselText();
                    }
                  }}
                  placeholder={t.adminAddPhrasePh}
                  className="hotel-input flex-1 px-2.5 py-1.5 text-xs font-bold"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleAddCarouselText}
                  className="btn-grad-info px-3 py-1.5 text-sm"
                >
                  +
                </button>
              </div>
              <div className="space-y-1.5 mb-2 max-h-[200px] overflow-y-auto">
                {editableTexts.length === 0 ? (
                  <div className="py-6 text-center text-xs text-[var(--theme-text-muted)]">
                    {t.adminNoPhrases}
                  </div>
                ) : (
                  editableTexts.map((txt, idx) => (
                    <div key={idx} className="flex items-center gap-1">
                      <input
                        type="text"
                        value={txt}
                        onChange={(e) => {
                          const next = [...editableTexts];
                          next[idx] = e.target.value;
                          setEditableTexts(next);
                        }}
                        className="hotel-input flex-1 px-2 py-1 text-xs"
                      />
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleSaveCarouselTextAt(idx)}
                        className="btn-grad-success px-2 py-1 text-xs rounded-lg"
                        title={t.save}
                      >
                        <Check className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleDeleteCarouselText(idx)}
                        className="btn-grad-danger px-2 py-1 text-xs rounded-lg"
                        title={t.delete}
                      >
                        ×
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
            <div className="text-[11px] text-[var(--theme-text-muted)] text-center">
              {t.adminPhrasesAutoHint}
            </div>
          </div>

          {/* Col 4: Room Photos (0 / 5) */}
          <div className="hotel-subtle-box p-3.5 flex flex-col justify-between">
            <div>
              <div className="flex justify-between items-center mb-2">
                <h6 className="font-bold text-sm mb-0">{t.adminRoomPhotosTitle}</h6>
                <span className="text-xs font-bold font-mono-nums text-[var(--theme-text-muted)] tabular-nums">
                  {selectedMediaRoom?.images?.length || 0} / 5
                </span>
              </div>
              <select
                value={selectedMediaRoom?.rowIndex || ''}
                onChange={(e) => setMediaRoomRowIndex(Number(e.target.value))}
                className="hotel-select w-full px-2.5 py-1.5 text-xs font-bold mb-2"
              >
                {appState.rooms.length === 0 ? (
                  <option value="">{t.adminNoRoomsOption}</option>
                ) : (
                  appState.rooms.map((rm) => (
                    <option key={rm.rowIndex} value={rm.rowIndex}>
                      {t.publicRoomUnit} {rm.number} — {trType(rm.type)}
                    </option>
                  ))
                )}
              </select>

              <div className="grid grid-cols-3 gap-1.5 mb-3 max-h-[190px] overflow-y-auto">
                {!selectedMediaRoom || (selectedMediaRoom.images || []).length === 0 ? (
                  <div className="col-span-3 py-8 text-center text-xs text-[var(--theme-text-muted)]">
                    {t.adminNoRoomPhotos}
                  </div>
                ) : (
                  selectedMediaRoom.images.map((src, idx) => (
                    <div
                      key={idx}
                      className="relative h-16 rounded-lg overflow-hidden border border-[var(--theme-border-soft)] bg-slate-900"
                    >
                      <img src={src} alt="" className="w-full h-full object-cover" />
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleDeleteRoomPhoto(idx)}
                        className="absolute top-0.5 end-0.5 w-5 h-5 rounded-full bg-rose-600 text-white text-xs font-extrabold flex items-center justify-center cursor-pointer"
                        aria-label={t.adminDeletePhotoAria}
                      >
                        ×
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
            <div>
              <input
                ref={roomPhotosFileRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={handleRoomPhotosSelected}
              />
              <button
                type="button"
                disabled={busy || !selectedMediaRoom}
                onClick={() => roomPhotosFileRef.current?.click()}
                className="btn-grad-warning w-full py-2 text-xs disabled:opacity-45"
              >
                {t.adminAddPhotosBtn}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Row 3: Hotel Map Location (Col 5) & Contact Details (Col 7) */}
      <section className="card-custom p-5">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Map Location */}
          <div className="lg:col-span-5 hotel-subtle-box p-4 flex flex-col justify-between gap-2">
            <div>
              <div className="flex justify-between items-center pb-2.5 mb-3 border-b border-[var(--theme-border-soft)]">
                <h5 className="font-bold text-[var(--theme-accent-primary)] text-sm mb-0 inline-flex items-center gap-1.5">
                  <MapPin className="w-4 h-4" />
                  <span>{t.adminLocationTitle}</span>
                </h5>
                <span
                  className={`text-[11px] font-bold ${
                    appState.hotelMapUrl
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-[var(--theme-text-muted)]'
                  }`}
                >
                  {appState.hotelMapUrl ? t.adminLocationPinned : t.adminLocationUnpinned}
                </span>
              </div>

              <div className="flex items-center gap-2 mb-2">
                <input
                  type="text"
                  dir="ltr"
                  value={hotelMapUrl}
                  onChange={(e) => setHotelMapUrl(e.target.value)}
                  placeholder={t.adminMapUrlPh}
                  className="hotel-input flex-1 px-3 py-2 text-xs font-mono-nums"
                />
                {liveLocationQrPreview && (
                  <div
                    className="border border-slate-300 rounded-lg bg-white p-1 shrink-0"
                    title={t.printLocationLabel}
                  >
                    <img
                      src={liveLocationQrPreview}
                      alt={t.printLocationQrAlt}
                      className="w-[46px] h-[46px] object-contain block"
                    />
                  </div>
                )}
              </div>
            </div>

            <div className="flex gap-2 flex-wrap mt-1">
              <button
                type="button"
                onClick={handleDetectCurrentGps}
                className="btn-grad-info px-3 py-2 text-xs"
              >
                <Compass className="w-3.5 h-3.5" />
                <span>{t.adminMyGpsBtn}</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleSaveLocation}
                className="btn-grad-primary flex-1 px-3 py-2 text-xs"
              >
                <MapPin className="w-3.5 h-3.5" />
                <span>{t.adminPinLocationBtn}</span>
              </button>
              {effectiveMapLink && (
                <a
                  href={effectiveMapLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-grad-secondary px-3 py-2 text-xs no-underline"
                >
                  {t.open}
                </a>
              )}
            </div>
          </div>

          {/* Contact Details */}
          <div className="lg:col-span-7 hotel-subtle-box p-4">
            <div className="flex items-center justify-between pb-2.5 mb-3 border-b border-[var(--theme-border-soft)]">
              <h5 className="font-bold text-[var(--theme-accent-primary)] text-sm mb-0 inline-flex items-center gap-1.5">
                <Phone className="w-4 h-4" />
                <span>{t.adminContactTitle}</span>
              </h5>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 text-sm">
              <div className="md:col-span-4">
                <label className="block text-xs font-bold mb-1">{t.setupHotelName}</label>
                <input
                  type="text"
                  value={hotelName}
                  onChange={(e) => setHotelName(e.target.value)}
                  placeholder={t.setupHotelNamePh}
                  className="hotel-input w-full px-3 py-1.5 text-xs"
                />
              </div>
              <div className="md:col-span-4">
                <label className="block text-xs font-bold mb-1">{t.adminAddressLabel}</label>
                <input
                  type="text"
                  value={hotelAddress}
                  onChange={(e) => setHotelAddress(e.target.value)}
                  placeholder={t.setupAddressPh}
                  className="hotel-input w-full px-3 py-1.5 text-xs"
                />
              </div>
              <div className="md:col-span-4">
                <label className="block text-xs font-bold mb-1">{t.setupEmail}</label>
                <input
                  type="email"
                  dir="ltr"
                  value={hotelEmail}
                  onChange={(e) => setHotelEmail(e.target.value)}
                  placeholder="info@hotel.com"
                  className="hotel-input w-full px-3 py-1.5 text-xs"
                />
              </div>
              <div className="md:col-span-3">
                <label className="block text-xs font-bold mb-1">{t.setupPhone1}</label>
                <input
                  type="tel"
                  dir="ltr"
                  value={hotelPhone1}
                  onChange={(e) => setHotelPhone1(e.target.value)}
                  placeholder="0750..."
                  className="hotel-input w-full px-3 py-1.5 text-xs font-mono-nums"
                />
              </div>
              <div className="md:col-span-3">
                <label className="block text-xs font-bold mb-1">{t.setupPhone2}</label>
                <input
                  type="tel"
                  dir="ltr"
                  value={hotelPhone2}
                  onChange={(e) => setHotelPhone2(e.target.value)}
                  placeholder="0770..."
                  className="hotel-input w-full px-3 py-1.5 text-xs font-mono-nums"
                />
              </div>
              <div className="md:col-span-3">
                <label className="block text-xs font-bold mb-1">{t.setupPhone3}</label>
                <input
                  type="tel"
                  dir="ltr"
                  value={hotelPhone3}
                  onChange={(e) => setHotelPhone3(e.target.value)}
                  placeholder="0780..."
                  className="hotel-input w-full px-3 py-1.5 text-xs font-mono-nums"
                />
              </div>
              <div className="md:col-span-3">
                <label className="block text-xs font-bold mb-1">{t.setupWhatsappInternal}</label>
                <input
                  type="tel"
                  dir="ltr"
                  value={hotelPhone}
                  onChange={(e) => setHotelPhone(e.target.value)}
                  placeholder="00964..."
                  className="hotel-input w-full px-3 py-1.5 text-xs font-mono-nums"
                />
              </div>
              <div className="md:col-span-12 mt-1">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleSaveContact}
                  className="btn-grad-success w-full py-2 text-xs"
                >
                  {t.save}
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Bottom Paired Strip: Dedicated Hotel Link & License / Activation Period with Eye Toggle */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        {/* Card 1: Dedicated Unique Hotel Link */}
        <section className="card-custom p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <h6 className="font-extrabold text-sm text-[var(--theme-accent-primary)] mb-0 inline-flex items-center gap-2">
              <Link2 className="w-4 h-4 shrink-0" />
              <span>{t.adminUniqueLinkTitle}</span>
            </h6>
            <button
              type="button"
              onClick={() => setShowHotelLinkCard((v) => !v)}
              aria-expanded={showHotelLinkCard}
              aria-label={showHotelLinkCard ? t.adminHideDetails : t.adminShowDetails}
              title={showHotelLinkCard ? t.adminHideDetails : t.adminShowDetails}
              className="w-9 h-9 rounded-xl border border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)] text-[var(--theme-text-main)] hover:border-blue-500/60 inline-flex items-center justify-center cursor-pointer transition shrink-0"
            >
              {showHotelLinkCard ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          {showHotelLinkCard && (
            <div className="pt-3.5 mt-3.5 border-t border-[var(--theme-border-soft)] space-y-3">
              <input
                type="text"
                readOnly
                dir="ltr"
                value={hotelUniqueUrl}
                onClick={(e) => e.currentTarget.select()}
                className="hotel-input w-full px-3 py-2 text-xs font-mono-nums"
                aria-label={t.adminUniqueLinkAria}
              />
              <button
                type="button"
                onClick={handleCopyHotelLink}
                className="btn-grad-primary w-full py-2 px-3 text-xs whitespace-nowrap"
              >
                <Copy className="w-3.5 h-3.5 shrink-0" />
                <span>{t.adminCopyLinkBtn}</span>
              </button>
            </div>
          )}
        </section>

        {/* Card 2: Activation Period & License Expiry */}
        <section className="card-custom p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <h6 className="font-extrabold text-sm text-[var(--theme-accent-primary)] mb-0 inline-flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>{t.adminActivationTitle}</span>
            </h6>
            <button
              type="button"
              onClick={() => setShowActivationCard((v) => !v)}
              aria-expanded={showActivationCard}
              aria-label={showActivationCard ? t.adminHideDetails : t.adminShowDetails}
              title={showActivationCard ? t.adminHideDetails : t.adminShowDetails}
              className="w-9 h-9 rounded-xl border border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)] text-[var(--theme-text-main)] hover:border-blue-500/60 inline-flex items-center justify-center cursor-pointer transition shrink-0"
            >
              {showActivationCard ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          {showActivationCard && (
            <div className="pt-3.5 mt-3.5 border-t border-[var(--theme-border-soft)] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="text-sm font-extrabold text-[var(--theme-heading)] truncate">
                  {appState.hotelName || t.adminControlFallback}
                </div>
                <ProgramIconImg brand={brand} className="w-6 h-6 rounded-md object-contain shrink-0" />
              </div>
              <div className="hotel-subtle-box px-3.5 py-2.5 flex items-center justify-between gap-2 flex-wrap">
                <span className={`inline-flex items-center gap-2 text-xs font-extrabold ${licenseTextClass}`}>
                  <span className={`w-2 h-2 rounded-full shrink-0 ${licenseDotClass}`} />
                  <span className="tabular-nums">{licenseStatusText}</span>
                </span>
                {licenseRemainingDays !== null && (
                  <span className="text-xs font-bold font-mono-nums text-[var(--theme-text-muted)] tabular-nums">
                    {tf('adminRemainingDaysLabel', { days: licenseRemainingDays })}
                  </span>
                )}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Edit Employee Modal */}
      {editEmp && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setEditEmp(null)}
        >
          <form
            onSubmit={handleSaveEditEmployee}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-[18px] bg-[var(--app-surface)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)] overflow-hidden shadow-2xl"
          >
            <div className="btn-grad-primary rounded-none flex items-center justify-between px-5 py-3.5 text-white font-extrabold text-sm">
              <span>{t.adminEditEmpTitle}</span>
              <button type="button" onClick={() => setEditEmp(null)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-bold mb-1">{t.adminEmpNameLabel}</label>
                <input
                  type="text"
                  value={editEmp.name}
                  onChange={(e) => setEditEmp({ ...editEmp, name: e.target.value })}
                  className="hotel-input w-full px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">
                  {t.adminEmpKeepPassLabel}
                </label>
                <input
                  type="text"
                  value={editEmp.pass}
                  onChange={(e) => setEditEmp({ ...editEmp, pass: e.target.value })}
                  className="hotel-input w-full px-3.5 py-2 text-sm"
                />
              </div>
              <div className="flex justify-between gap-2.5">
                <button
                  type="button"
                  onClick={() => setEditEmp(null)}
                  className="btn-grad-secondary px-4 min-h-[40px] text-xs"
                >
                  {t.cancel}
                </button>
                <button type="submit" disabled={busy} className="btn-grad-primary px-5 min-h-[40px] text-xs">
                  {t.adminSaveChangesBtn}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Delete Employee Confirm Modal */}
      {deleteEmpTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setDeleteEmpTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-[18px] bg-[var(--app-surface)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)] p-6 text-center space-y-4 shadow-2xl"
          >
            <Trash2 className="w-9 h-9 text-rose-600 mx-auto" />
            <h4 className="font-extrabold text-base">{t.adminDeleteEmpTitle}</h4>
            <p className="text-xs text-[var(--theme-text-muted)]">
              {tf('adminDeleteEmpConfirm', { name: deleteEmpTarget.name })}
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteEmpTarget(null)}
                className="btn-grad-secondary min-h-[40px] text-xs"
              >
                {t.undo}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleConfirmDeleteEmployee}
                className="btn-grad-danger min-h-[40px] text-xs"
              >
                {t.adminConfirmDeleteBtn}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Room Modal */}
      {editRoom && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setEditRoom(null)}
        >
          <form
            onSubmit={handleSaveEditRoom}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-[18px] bg-[var(--app-surface)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)] overflow-hidden shadow-2xl text-sm"
          >
            <div className="btn-grad-warning rounded-none flex items-center justify-between px-5 py-3.5 font-extrabold text-sm">
              <span>{t.adminEditRoomTitle}</span>
              <button type="button" onClick={() => setEditRoom(null)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-bold mb-1">{t.adminColRoomNumber}</label>
                <input
                  type="text"
                  value={editRoom.number}
                  onChange={(e) => setEditRoom({ ...editRoom, number: e.target.value })}
                  className="hotel-input w-full px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">{t.adminRoomTypeLabel}</label>
                <select
                  value={editRoom.type}
                  onChange={(e) => setEditRoom({ ...editRoom, type: e.target.value as RoomType })}
                  className="hotel-select w-full px-3 py-2"
                >
                  {ROOM_TYPES.map((rt) => (
                    <option key={rt} value={rt}>
                      {trType(rt)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">{t.adminBedsLabel}</label>
                <input
                  type="text"
                  value={editRoom.beds}
                  onChange={(e) => setEditRoom({ ...editRoom, beds: e.target.value })}
                  className="hotel-input w-full px-3 py-2 tabular-nums"
                />
              </div>

              <label className="hotel-subtle-box flex items-center gap-2 p-3 text-xs font-bold cursor-pointer">
                <input
                  type="checkbox"
                  disabled={editRoom.status === 'مشغولة'}
                  checked={editRoom.isMaintenance}
                  onChange={(e) => setEditRoom({ ...editRoom, isMaintenance: e.target.checked })}
                  className="w-4 h-4 accent-slate-700"
                />
                <span>
                  {t.adminRoomMaintCheck}{' '}
                  {editRoom.status === 'مشغولة' ? t.adminRoomMaintOccNote : ''}
                </span>
              </label>

              <div className="flex justify-between gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setEditRoom(null)}
                  className="btn-grad-secondary px-4 min-h-[40px] text-xs"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="btn-grad-warning px-5 min-h-[40px] text-xs"
                >
                  {t.save}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Delete Room Confirm Modal */}
      {deleteRoomTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setDeleteRoomTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-[18px] bg-[var(--app-surface)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)] overflow-hidden shadow-2xl"
          >
            <div className="btn-grad-danger rounded-none flex items-center justify-between px-5 py-3.5 text-white font-extrabold text-sm">
              <span>{t.adminDeleteRoomTitle}</span>
              <button type="button" onClick={() => setDeleteRoomTarget(null)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 text-center space-y-4">
              <p className="font-bold text-sm mb-1">
                {tf('adminDeleteRoomConfirm', { room: deleteRoomTarget.number })}
              </p>
              <p className="text-xs text-[var(--theme-text-muted)]">
                {t.adminDeleteRoomSub}
              </p>
              <div className="flex justify-center gap-3">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleConfirmDeleteRoom}
                  className="btn-grad-danger px-5 min-h-[40px] text-xs"
                >
                  {t.delete}
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteRoomTarget(null)}
                  className="btn-grad-secondary px-5 min-h-[40px] text-xs"
                >
                  {t.cancel}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      <AdminFirebaseDataModal
        open={showFirebaseData}
        onClose={() => setShowFirebaseData(false)}
        showAlert={showAlert}
      />

      <StaffHrModal
        open={showHrModal}
        employees={appState.employees}
        hrEntries={appState.hrEntries || []}
        initialEmployeeName={hrInitialEmpName}
        busy={busy}
        onClose={() => {
          setShowHrModal(false);
          setHrInitialEmpName(undefined);
        }}
        onSaveSalary={handleSaveEmployeeSalary}
        onAddHrEntry={handleAddHrEntry}
        onDeleteHrEntry={handleDeleteHrEntry}
        showAlert={showAlert}
      />

      {/* Revenue, Employees, Expenses/HR & Smart Net Profit Reports Modal */}
      {showReportsModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 sm:p-5"
          onClick={() => setShowReportsModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-6xl max-h-[92vh] flex flex-col rounded-[20px] bg-[var(--app-surface)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)] overflow-hidden shadow-2xl"
          >
            {/* Modal Header */}
            <div className="btn-grad-primary rounded-none flex items-center justify-between gap-2 px-5 py-3.5 text-white">
              <div className="flex items-center gap-2.5">
                <BarChart3 className="w-5 h-5 shrink-0" />
                <div>
                  <h4 className="font-extrabold text-sm sm:text-base mb-0">
                    {t.adminReportsModalTitle}
                  </h4>
                  <p className="text-[11px] text-white/85 mb-0 tabular-nums">
                    {tf('printPeriodLine', { from: repFrom, to: repTo })}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowReportsModal(false)}
                className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 cursor-pointer"
                aria-label={t.close}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Filter & Tab Toolbar */}
            <div className="px-4 sm:px-5 py-3 border-b border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 flex-1 min-w-[260px]">
                  <button
                    type="button"
                    onClick={() => setReportTab('revenue')}
                    className={`px-3 py-2 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition ${
                      reportTab === 'revenue'
                        ? 'btn-grad-primary text-white shadow-xs'
                        : 'bg-[var(--app-surface)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)] hover:border-blue-500/50'
                    }`}
                  >
                    <BarChart3 className="w-3.5 h-3.5 shrink-0" />
                    <span>{t.adminTabRevenue}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setReportTab('employees')}
                    className={`px-3 py-2 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition ${
                      reportTab === 'employees'
                        ? 'btn-grad-primary text-white shadow-xs'
                        : 'bg-[var(--app-surface)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)] hover:border-blue-500/50'
                    }`}
                  >
                    <Users className="w-3.5 h-3.5 shrink-0" />
                    <span>{t.adminTabEmpProfits}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setReportTab('expenses_hr')}
                    className={`px-3 py-2 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition ${
                      reportTab === 'expenses_hr'
                        ? 'btn-grad-primary text-white shadow-xs'
                        : 'bg-[var(--app-surface)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)] hover:border-blue-500/50'
                    }`}
                  >
                    <Receipt className="w-3.5 h-3.5 shrink-0" />
                    <span>{t.adminTabExpensesHr}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setReportTab('net_profit')}
                    className={`px-3 py-2 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition ${
                      reportTab === 'net_profit'
                        ? 'btn-grad-primary text-white shadow-xs'
                        : 'bg-[var(--app-surface)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)] hover:border-blue-500/50'
                    }`}
                  >
                    <Calculator className="w-3.5 h-3.5 shrink-0" />
                    <span>{t.adminTabNetProfit}</span>
                  </button>
                </div>

                {reportData && <DocumentLangSelector value={docLang} onChange={setDocLang} compact />}
              </div>

              <div className="flex flex-wrap items-end gap-2">
                <div className="flex-1 min-w-[130px]">
                  <label className="block text-[11px] font-bold text-[var(--theme-text-muted)] mb-1">
                    {t.rmFromDateLabel}
                  </label>
                  <input
                    type="date"
                    value={repFrom}
                    onChange={(e) => setRepFrom(e.target.value)}
                    className="hotel-input w-full px-2.5 py-1.5 text-xs font-semibold tabular-nums"
                  />
                </div>
                <div className="flex-1 min-w-[130px]">
                  <label className="block text-[11px] font-bold text-[var(--theme-text-muted)] mb-1">
                    {t.rmToDateLabel}
                  </label>
                  <input
                    type="date"
                    value={repTo}
                    onChange={(e) => setRepTo(e.target.value)}
                    className="hotel-input w-full px-2.5 py-1.5 text-xs font-semibold tabular-nums"
                  />
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleRunReport()}
                  className="btn-grad-primary px-4 py-2 text-xs min-h-[36px] whitespace-nowrap"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>{t.search}</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleResetReport}
                  className="btn-grad-undo px-3.5 py-2 text-xs min-h-[36px] whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{t.back}</span>
                </button>

                {reportData && reportTab === 'revenue' && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        onPrint({
                          kind: 'checkout_report',
                          lang: docLang,
                          brand,
                          fromDate: repFrom,
                          toDate: repTo,
                          rooms: reportData.rooms,
                          grandTotalCount: reportData.grandTotalCount,
                          grandTotalAmount: reportData.grandTotalAmount,
                          paymentSummary: reportData.paymentSummary,
                          activeAdvanceSummary: reportData.activeAdvanceSummary,
                          activeAdvanceTotal: reportData.activeAdvanceTotal,
                        })
                      }
                      className="btn-grad-secondary px-4 py-2 text-xs min-h-[36px] whitespace-nowrap"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>{t.print}</span>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await captureElementToPngAndShare(
                          reportCaptureRef.current,
                          `revenue-${repFrom}-to-${repTo}.png`,
                          appState.hotelPhone,
                          {
                            brand,
                            lang: docLang,
                            logoOnly: true,
                            title: docI18n.t.printCheckoutHeader,
                            subtitle: docI18n.tf('printPeriodLine', {
                              from: repFrom,
                              to: repTo,
                            }),
                            summaryBoxes: reportData.paymentSummary
                              ? PAYMENT_KEYS.map((k) => ({
                                  label: docI18n.trPayment(k),
                                  value: `${(reportData.paymentSummary?.[k] || 0).toLocaleString()} ${docI18n.t.currencyIqd}`,
                                }))
                              : undefined,
                            headers: [
                              docI18n.t.adminColRoomShort,
                              docI18n.t.adminColOccShort,
                              docI18n.t.adminColAmtShort,
                            ],
                            rows: reportData.rooms.map((row) => [
                              row.room,
                              String(row.count),
                              `${row.totalAmount.toLocaleString()} ${docI18n.t.currencyDinar}`,
                            ]),
                            footerRow: [
                              docI18n.t.adminTotalShort,
                              String(reportData.grandTotalCount),
                              `${reportData.grandTotalAmount.toLocaleString()} ${docI18n.t.currencyDinar}`,
                            ],
                          }
                        );
                        if (!ok) showAlert(t.error, t.errGenericOp, 'error');
                      }}
                      className="btn-grad-success px-4 py-2 text-xs min-h-[36px] whitespace-nowrap"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>{t.adminSharePngBtn}</span>
                    </button>
                  </>
                )}

                {reportData && reportTab === 'employees' && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        onPrint({
                          kind: 'employee_profits_report',
                          lang: docLang,
                          brand,
                          fromDate: repFrom,
                          toDate: repTo,
                          employees: reportData.employees || [],
                          grandTotalCount: reportData.grandTotalCount,
                          grandTotalAmount: reportData.grandTotalAmount,
                        })
                      }
                      className="btn-grad-secondary px-4 py-2 text-xs min-h-[36px] whitespace-nowrap"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>{t.print}</span>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const empList = reportData.employees || [];
                        const totalCash = empList.reduce(
                          (sum, emp) => sum + Number(emp.byPayment?.['نقدي'] || 0),
                          0
                        );
                        const totalOther = Math.max(0, reportData.grandTotalAmount - totalCash);
                        const ok = await captureElementToPngAndShare(
                          employeeReportCaptureRef.current,
                          `employee-profits-${repFrom}-to-${repTo}.png`,
                          appState.hotelPhone,
                          {
                            brand,
                            lang: docLang,
                            logoOnly: true,
                            title: docI18n.t.printEmpProfitsHeader,
                            subtitle: docI18n.tf('printPeriodLine', {
                              from: repFrom,
                              to: repTo,
                            }),
                            summaryBoxes: [
                              {
                                label: docI18n.t.adminActiveStaffKpi,
                                value: String(empList.length),
                              },
                              {
                                label: docI18n.t.adminTotalOpsKpi,
                                value: String(reportData.grandTotalCount),
                              },
                              {
                                label: docI18n.t.adminTotalProfitsKpi,
                                value: `${reportData.grandTotalAmount.toLocaleString()} ${docI18n.t.currencyIqd}`,
                              },
                            ],
                            headers: [
                              '#',
                              docI18n.t.printColEmpName,
                              docI18n.t.printColEmpOps,
                              docI18n.trPayment('نقدي'),
                              docI18n.t.printColEmpOtherPay,
                              docI18n.t.acctEmpSalaryCol,
                              docI18n.t.acctEmpAdvancesCol,
                              docI18n.t.acctEmpLeavesCol,
                              docI18n.t.printColEmpEarned,
                            ],
                            rows: empList.map((emp, idx) => {
                              const cashVal = Number(emp.byPayment?.['نقدي'] || 0);
                              const otherVal = Math.max(0, emp.totalAmount - cashVal);
                              return [
                                String(idx + 1),
                                emp.name,
                                String(emp.count),
                                `${cashVal.toLocaleString()} ${docI18n.t.currencyIqd}`,
                                `${otherVal.toLocaleString()} ${docI18n.t.currencyIqd}`,
                                `${Number(emp.salary || 0).toLocaleString()} ${docI18n.t.currencyIqd}`,
                                `${Number(emp.advancesTotal || 0).toLocaleString()} ${docI18n.t.currencyIqd}`,
                                String(Number(emp.leaveDaysTotal || 0)),
                                `${emp.totalAmount.toLocaleString()} ${docI18n.t.currencyDinar}`,
                              ];
                            }),
                            footerRow: [
                              docI18n.t.printGrandTotalLabel,
                              String(empList.length),
                              String(reportData.grandTotalCount),
                              `${totalCash.toLocaleString()} ${docI18n.t.currencyIqd}`,
                              `${totalOther.toLocaleString()} ${docI18n.t.currencyIqd}`,
                              `${empList.reduce((s, e) => s + Number(e.salary || 0), 0).toLocaleString()} ${docI18n.t.currencyIqd}`,
                              `${empList.reduce((s, e) => s + Number(e.advancesTotal || 0), 0).toLocaleString()} ${docI18n.t.currencyIqd}`,
                              String(empList.reduce((s, e) => s + Number(e.leaveDaysTotal || 0), 0)),
                              `${reportData.grandTotalAmount.toLocaleString()} ${docI18n.t.currencyDinar}`,
                            ],
                          }
                        );
                        if (!ok) showAlert(t.error, t.errGenericOp, 'error');
                      }}
                      className="btn-grad-success px-4 py-2 text-xs min-h-[36px] whitespace-nowrap"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>{t.adminSharePngBtn}</span>
                    </button>
                  </>
                )}

                {reportData && reportTab === 'net_profit' && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        const grossRev = Number(reportData.grandTotalAmount || 0);
                        const totExp = Number(reportData.totalExpenses || 0);
                        const totSal = Number(reportData.totalSalaries || 0);
                        const totAdv = Number(reportData.totalAdvances || 0);
                        const totDed = totExp + totSal + totAdv;
                        const pbt = Number(reportData.profitBeforeTax ?? grossRev - totDed);
                        const tPct = Number(reportData.taxPercent ?? appState.taxPercent ?? 0);
                        const tAmt = Number(reportData.taxAmount ?? 0);
                        const netP = Number(reportData.netProfit ?? pbt - tAmt);
                        const margin = grossRev > 0 ? (netP / grossRev) * 100 : 0;
                        onPrint({
                          kind: 'net_profit_report',
                          lang: docLang,
                          brand,
                          fromDate: repFrom,
                          toDate: repTo,
                          grossRevenue: grossRev,
                          activeAdvanceTotal: Number(reportData.activeAdvanceTotal || 0),
                          totalExpenses: totExp,
                          totalSalaries: totSal,
                          totalAdvances: totAdv,
                          totalDeductions: totDed,
                          profitBeforeTax: pbt,
                          taxPercent: tPct,
                          taxAmount: tAmt,
                          netProfit: netP,
                          expensesByCategory: reportData.expensesByCategory || [],
                          employeesCount: (appState.employees || []).length,
                          netMarginPercent: margin,
                        });
                      }}
                      className="btn-grad-secondary px-4 py-2 text-xs min-h-[36px] whitespace-nowrap"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>{t.print}</span>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const grossRev = Number(reportData.grandTotalAmount || 0);
                        const totExp = Number(reportData.totalExpenses || 0);
                        const totSal = Number(reportData.totalSalaries || 0);
                        const totAdv = Number(reportData.totalAdvances || 0);
                        const totDed = totExp + totSal + totAdv;
                        const pbt = Number(reportData.profitBeforeTax ?? grossRev - totDed);
                        const tPct = Number(reportData.taxPercent ?? appState.taxPercent ?? 0);
                        const tAmt = Number(reportData.taxAmount ?? 0);
                        const netP = Number(reportData.netProfit ?? pbt - tAmt);
                        const ok = await captureElementToPngAndShare(
                          netProfitCaptureRef.current,
                          `net-profit-${repFrom}-to-${repTo}.png`,
                          appState.hotelPhone,
                          {
                            brand,
                            lang: docLang,
                            logoOnly: true,
                            title: docI18n.t.printNetProfitHeader,
                            subtitle: docI18n.tf('printPeriodLine', {
                              from: repFrom,
                              to: repTo,
                            }),
                            summaryBoxes: [
                              {
                                label: docI18n.t.acctGrossRevenue,
                                value: `${grossRev.toLocaleString()} ${docI18n.t.currencyIqd}`,
                              },
                              {
                                label: docI18n.t.acctTotalDeductions,
                                value: `${totDed.toLocaleString()} ${docI18n.t.currencyIqd}`,
                              },
                              {
                                label: docI18n.tf('acctTaxDeducted', { rate: tPct }),
                                value: `${tAmt.toLocaleString()} ${docI18n.t.currencyIqd}`,
                              },
                              {
                                label: docI18n.t.acctFinalNetProfit,
                                value: `${netP.toLocaleString()} ${docI18n.t.currencyIqd}`,
                              },
                            ],
                            headers: [
                              docI18n.t.acctIncomeStatementTitle,
                              docI18n.t.printColAmount,
                            ],
                            rows: [
                              [
                                docI18n.t.acctGrossRevenue,
                                `+ ${grossRev.toLocaleString()} ${docI18n.t.currencyIqd}`,
                              ],
                              [
                                docI18n.t.acctTotalExpenses,
                                `- ${totExp.toLocaleString()} ${docI18n.t.currencyIqd}`,
                              ],
                              [
                                docI18n.t.acctTotalSalaries,
                                `- ${totSal.toLocaleString()} ${docI18n.t.currencyIqd}`,
                              ],
                              [
                                docI18n.t.acctTotalAdvances,
                                `- ${totAdv.toLocaleString()} ${docI18n.t.currencyIqd}`,
                              ],
                              [
                                docI18n.t.acctProfitBeforeTax,
                                `${pbt.toLocaleString()} ${docI18n.t.currencyIqd}`,
                              ],
                              [
                                docI18n.tf('acctTaxDeducted', { rate: tPct }),
                                `- ${tAmt.toLocaleString()} ${docI18n.t.currencyIqd}`,
                              ],
                            ],
                            footerRow: [
                              docI18n.t.acctFinalNetProfit,
                              `${netP.toLocaleString()} ${docI18n.t.currencyIqd}`,
                            ],
                          }
                        );
                        if (!ok) showAlert(t.error, t.errGenericOp, 'error');
                      }}
                      className="btn-grad-success px-4 py-2 text-xs min-h-[36px] whitespace-nowrap"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>{t.adminSharePngBtn}</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Modal Scrollable Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
              {busy && !reportData ? (
                <div className="py-14 text-center text-sm font-bold text-[var(--theme-text-muted)]">
                  {t.auditLoadingMsg}
                </div>
              ) : !reportData ? (
                <div className="py-12 text-center text-sm text-[var(--theme-text-muted)]">
                  {t.adminWarnDateRange}
                </div>
              ) : reportTab === 'revenue' ? (
                <>
                  {reportData.paymentSummary && (
                    <div className="p-2.5 rounded-xl border border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)] grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-center text-xs">
                      {PAYMENT_KEYS.map((k) => (
                        <div
                          key={k}
                          className="p-2 rounded-lg bg-[var(--app-surface)] border border-[var(--theme-border-soft)]"
                        >
                          <div className="font-bold text-[var(--theme-text-muted)]">
                            {trPayment(k)}
                          </div>
                          <div className="font-extrabold tabular-nums mt-0.5 text-sm">
                            {(reportData.paymentSummary?.[k] || 0).toLocaleString()}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {reportData.activeAdvanceTotal !== undefined &&
                    reportData.activeAdvanceTotal > 0 && (
                      <div className="p-3 rounded-xl border border-sky-400/50 bg-sky-50 dark:bg-sky-950/30 text-xs font-bold text-sky-800 dark:text-sky-200 tabular-nums">
                        {tf('adminAdvancePaymentsLine', {
                          amount: reportData.activeAdvanceTotal.toLocaleString(),
                        })}
                      </div>
                    )}

                  <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-[var(--app-surface)]">
                    <table className="w-full text-center text-xs sm:text-sm">
                      <thead className="bg-[#0f172a] text-white">
                        <tr>
                          <th className="py-2.5 px-3">{t.adminColRoomNumber}</th>
                          <th className="py-2.5 px-3">{t.adminColOccCount}</th>
                          <th className="py-2.5 px-3">{t.adminColCollected}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--theme-border-soft)]">
                        {reportData.rooms.map((row) => (
                          <tr key={row.room} className="hover:bg-black/[0.02] dark:hover:bg-white/[0.03]">
                            <td className="py-2.5 px-3 font-bold">
                              {t.publicRoomUnit} {row.room}
                            </td>
                            <td className="py-2.5 px-3 tabular-nums">{row.count}</td>
                            <td className="py-2.5 px-3 tabular-nums font-bold text-emerald-600 dark:text-emerald-400">
                              {row.totalAmount.toLocaleString()} {t.currencyIqd}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot className="bg-slate-100 dark:bg-[#2b2f36] border-t-2 border-[#0f172a] font-extrabold">
                        <tr>
                          <td className="py-2.5 px-3">{t.printGrandTotalLabel}</td>
                          <td className="py-2.5 px-3 text-[var(--theme-accent-primary)] tabular-nums">
                            {reportData.grandTotalCount}
                          </td>
                          <td className="py-2.5 px-3 text-emerald-600 dark:text-emerald-400 tabular-nums">
                            {reportData.grandTotalAmount.toLocaleString()} {t.currencyIqd}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </>
              ) : reportTab === 'employees' ? (
                <>
                  {/* Employee Profits + HR KPI Strip */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-center">
                    <div className="p-3 rounded-xl border border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)]">
                      <div className="text-xs font-bold text-[var(--theme-text-muted)]">
                        {t.adminActiveStaffKpi}
                      </div>
                      <div className="text-lg font-extrabold tabular-nums mt-0.5">
                        {(reportData.employees || []).length}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl border border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)]">
                      <div className="text-xs font-bold text-[var(--theme-text-muted)]">
                        {t.adminTotalOpsKpi}
                      </div>
                      <div className="text-lg font-extrabold text-[var(--theme-accent-primary)] tabular-nums mt-0.5">
                        {reportData.grandTotalCount}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl border border-emerald-500/40 bg-emerald-50/70 dark:bg-emerald-950/30">
                      <div className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                        {t.adminTotalProfitsKpi}
                      </div>
                      <div className="text-lg font-extrabold text-emerald-700 dark:text-emerald-300 tabular-nums mt-0.5">
                        {reportData.grandTotalAmount.toLocaleString()} {t.currencyIqd}
                      </div>
                    </div>
                  </div>

                  {/* Employee Earnings + Salary/Advances/Leaves Table */}
                  <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-[var(--app-surface)]">
                    <table className="w-full text-center text-xs sm:text-sm">
                      <thead className="bg-[#0f172a] text-white">
                        <tr>
                          <th className="py-2.5 px-2.5 w-10">#</th>
                          <th className="py-2.5 px-2.5">{t.printColEmpName}</th>
                          <th className="py-2.5 px-2.5">{t.printColEmpOps}</th>
                          <th className="py-2.5 px-2.5">{trPayment('نقدي')}</th>
                          <th className="py-2.5 px-2.5">{t.printColEmpOtherPay}</th>
                          <th className="py-2.5 px-2.5">{t.acctEmpSalaryCol}</th>
                          <th className="py-2.5 px-2.5">{t.acctEmpAdvancesCol}</th>
                          <th className="py-2.5 px-2.5">{t.acctEmpLeavesCol}</th>
                          <th className="py-2.5 px-2.5">{t.printColEmpEarned}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--theme-border-soft)]">
                        {!reportData.employees || reportData.employees.length === 0 ? (
                          <tr>
                            <td colSpan={9} className="py-8 text-[var(--theme-text-muted)]">
                              {t.adminNoEmpProfits}
                            </td>
                          </tr>
                        ) : (
                          reportData.employees.map((emp, idx) => {
                            const cashVal = Number(emp.byPayment?.['نقدي'] || 0);
                            const otherVal = Math.max(0, emp.totalAmount - cashVal);
                            return (
                              <tr
                                key={emp.name}
                                className="hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
                              >
                                <td className="py-2.5 px-2.5 tabular-nums text-[var(--theme-text-muted)] font-bold">
                                  {idx + 1}
                                </td>
                                <td className="py-2.5 px-2.5 font-extrabold">{emp.name}</td>
                                <td className="py-2.5 px-2.5 tabular-nums font-bold">{emp.count}</td>
                                <td className="py-2.5 px-2.5 tabular-nums">
                                  {cashVal.toLocaleString()} {t.currencyIqd}
                                </td>
                                <td className="py-2.5 px-2.5 tabular-nums">
                                  {otherVal.toLocaleString()} {t.currencyIqd}
                                </td>
                                <td className="py-2.5 px-2.5 tabular-nums">
                                  {Number(emp.salary || 0).toLocaleString()} {t.currencyIqd}
                                </td>
                                <td className="py-2.5 px-2.5 tabular-nums text-amber-600 dark:text-amber-400">
                                  {Number(emp.advancesTotal || 0).toLocaleString()} {t.currencyIqd}
                                </td>
                                <td className="py-2.5 px-2.5 tabular-nums text-sky-600 dark:text-sky-400">
                                  {Number(emp.leaveDaysTotal || 0)}
                                </td>
                                <td className="py-2.5 px-2.5 tabular-nums font-extrabold text-emerald-600 dark:text-emerald-400">
                                  {emp.totalAmount.toLocaleString()} {t.currencyIqd}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                      {reportData.employees && reportData.employees.length > 0 && (
                        <tfoot className="bg-slate-100 dark:bg-[#2b2f36] border-t-2 border-[#0f172a] font-extrabold">
                          {(() => {
                            const totalCash = reportData.employees.reduce(
                              (sum, emp) => sum + Number(emp.byPayment?.['نقدي'] || 0),
                              0
                            );
                            const totalOther = Math.max(0, reportData.grandTotalAmount - totalCash);
                            const totalSal = reportData.employees.reduce(
                              (sum, emp) => sum + Number(emp.salary || 0),
                              0
                            );
                            const totalAdv = reportData.employees.reduce(
                              (sum, emp) => sum + Number(emp.advancesTotal || 0),
                              0
                            );
                            const totalLeaves = reportData.employees.reduce(
                              (sum, emp) => sum + Number(emp.leaveDaysTotal || 0),
                              0
                            );
                            return (
                              <tr>
                                <td colSpan={2} className="py-2.5 px-2.5">
                                  {t.printGrandTotalLabel}
                                </td>
                                <td className="py-2.5 px-2.5 text-[var(--theme-accent-primary)] tabular-nums">
                                  {reportData.grandTotalCount}
                                </td>
                                <td className="py-2.5 px-2.5 tabular-nums">
                                  {totalCash.toLocaleString()} {t.currencyIqd}
                                </td>
                                <td className="py-2.5 px-2.5 tabular-nums">
                                  {totalOther.toLocaleString()} {t.currencyIqd}
                                </td>
                                <td className="py-2.5 px-2.5 tabular-nums">
                                  {totalSal.toLocaleString()} {t.currencyIqd}
                                </td>
                                <td className="py-2.5 px-2.5 tabular-nums">
                                  {totalAdv.toLocaleString()} {t.currencyIqd}
                                </td>
                                <td className="py-2.5 px-2.5 tabular-nums">{totalLeaves}</td>
                                <td className="py-2.5 px-2.5 text-emerald-600 dark:text-emerald-400 tabular-nums">
                                  {reportData.grandTotalAmount.toLocaleString()} {t.currencyIqd}
                                </td>
                              </tr>
                            );
                          })()}
                        </tfoot>
                      )}
                    </table>
                  </div>
                </>
              ) : reportTab === 'expenses_hr' ? (
                <>
                  {/* Period Expenses, Salaries & HR Overview */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-center">
                    <div className="p-3 rounded-xl border border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)]">
                      <div className="text-xs font-bold text-[var(--theme-text-muted)]">
                        {t.acctTotalExpenses}
                      </div>
                      <div className="text-lg font-extrabold text-rose-600 dark:text-rose-400 tabular-nums mt-0.5">
                        {Number(reportData.totalExpenses || 0).toLocaleString()} {t.currencyIqd}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl border border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)]">
                      <div className="text-xs font-bold text-[var(--theme-text-muted)]">
                        {t.acctTotalSalaries}
                      </div>
                      <div className="text-lg font-extrabold text-orange-600 dark:text-orange-400 tabular-nums mt-0.5">
                        {Number(reportData.totalSalaries || 0).toLocaleString()} {t.currencyIqd}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl border border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)]">
                      <div className="text-xs font-bold text-[var(--theme-text-muted)]">
                        {t.acctTotalAdvances}
                      </div>
                      <div className="text-lg font-extrabold text-amber-600 dark:text-amber-400 tabular-nums mt-0.5">
                        {Number(reportData.totalAdvances || 0).toLocaleString()} {t.currencyIqd}
                      </div>
                    </div>
                  </div>

                  {/* Category Breakdown + Expense Log */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                    <div className="lg:col-span-4 rounded-xl border border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)] p-3.5 space-y-2.5">
                      <h6 className="font-extrabold text-xs mb-0">
                        {t.expCategoriesSummaryTitle}
                      </h6>
                      {(reportData.expensesByCategory || []).length === 0 ? (
                        <div className="py-6 text-center text-xs text-[var(--theme-text-muted)]">
                          {t.expNoExpenses}
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {(reportData.expensesByCategory || []).map((cat) => {
                            const tot = Number(reportData.totalExpenses || 0);
                            const pct = tot > 0 ? Math.round((cat.totalAmount / tot) * 100) : 0;
                            return (
                              <div key={cat.category} className="space-y-1">
                                <div className="flex justify-between text-xs">
                                  <span className="font-bold">
                                    {cat.category} ({cat.count})
                                  </span>
                                  <span className="font-extrabold tabular-nums">
                                    {cat.totalAmount.toLocaleString()} {t.currencyIqd}
                                  </span>
                                </div>
                                <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                                  <div
                                    style={{ width: `${pct}%` }}
                                    className="h-full bg-rose-500 rounded-full"
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <div className="lg:col-span-8 overflow-x-auto rounded-xl border border-[var(--theme-border-soft)] bg-[var(--app-surface)]">
                      <table className="w-full text-center text-xs">
                        <thead className="bg-[#0f172a] text-white">
                          <tr>
                            <th className="py-2.5 px-3 text-start">{t.expSelectCategoryLabel}</th>
                            <th className="py-2.5 px-3">{t.printColAmount}</th>
                            <th className="py-2.5 px-3">{t.expDateLabel}</th>
                            <th className="py-2.5 px-3 text-start">{t.expNoteLabel}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--theme-border-soft)]">
                          {(reportData.expenses || []).length === 0 ? (
                            <tr>
                              <td colSpan={4} className="py-6 text-[var(--theme-text-muted)]">
                                {t.expNoExpenses}
                              </td>
                            </tr>
                          ) : (
                            (reportData.expenses || []).map((ex) => (
                              <tr key={ex.id}>
                                <td className="py-2 px-3 text-start font-bold">{ex.category}</td>
                                <td className="py-2 px-3 tabular-nums font-bold text-rose-600 dark:text-rose-400">
                                  {Number(ex.amount || 0).toLocaleString()} {t.currencyIqd}
                                </td>
                                <td className="py-2 px-3 tabular-nums text-[var(--theme-text-muted)]">
                                  {ex.expenseDate}
                                </td>
                                <td className="py-2 px-3 text-start">{ex.note || '—'}</td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Period HR Advances & Leaves */}
                  <div className="space-y-2">
                    <h6 className="font-extrabold text-xs mb-0">
                      {tf('hrHistoryTitle', {
                        count:
                          (reportData.hrAdvances || []).length +
                          (reportData.hrLeaves || []).length,
                      })}
                    </h6>
                    <div className="overflow-x-auto rounded-xl border border-[var(--theme-border-soft)] bg-[var(--app-surface)]">
                      <table className="w-full text-center text-xs">
                        <thead className="bg-[var(--theme-surface-light)] border-b border-[var(--theme-border-soft)] font-extrabold">
                          <tr>
                            <th className="py-2 px-3 text-start">{t.hrSelectEmpLabel}</th>
                            <th className="py-2 px-3">{t.adminColType}</th>
                            <th className="py-2 px-3">{t.printColAmount}</th>
                            <th className="py-2 px-3">{t.hrEntryDateLabel}</th>
                            <th className="py-2 px-3 text-start">{t.hrNoteLabel}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--theme-border-soft)]">
                          {[...(reportData.hrAdvances || []), ...(reportData.hrLeaves || [])].length ===
                          0 ? (
                            <tr>
                              <td colSpan={5} className="py-6 text-[var(--theme-text-muted)]">
                                {t.hrNoEntries}
                              </td>
                            </tr>
                          ) : (
                            [...(reportData.hrAdvances || []), ...(reportData.hrLeaves || [])].map(
                              (entry) => (
                                <tr key={entry.id}>
                                  <td className="py-2 px-3 text-start font-bold">
                                    {entry.employeeName}
                                  </td>
                                  <td className="py-2 px-3 font-bold">
                                    {entry.kind === 'advance' ? t.hrKindAdvance : t.hrKindLeave}
                                  </td>
                                  <td className="py-2 px-3 tabular-nums font-bold">
                                    {entry.kind === 'advance'
                                      ? `${Number(entry.amount || 0).toLocaleString()} ${t.currencyIqd}`
                                      : `${entry.leaveDays} ${t.hrColLeaves}`}
                                  </td>
                                  <td className="py-2 px-3 tabular-nums text-[var(--theme-text-muted)]">
                                    {entry.kind === 'leave' && entry.fromDate
                                      ? `${entry.fromDate} → ${entry.toDate || entry.fromDate}`
                                      : entry.entryDate}
                                  </td>
                                  <td className="py-2 px-3 text-start">{entry.note || '—'}</td>
                                </tr>
                              )
                            )
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              ) : (
                (() => {
                  const grossRev = Number(reportData.grandTotalAmount || 0);
                  const totExp = Number(reportData.totalExpenses || 0);
                  const totSal = Number(reportData.totalSalaries || 0);
                  const totAdv = Number(reportData.totalAdvances || 0);
                  const totDed = totExp + totSal + totAdv;
                  const pbt = Number(reportData.profitBeforeTax ?? grossRev - totDed);
                  const tPct = Number(reportData.taxPercent ?? appState.taxPercent ?? 0);
                  const tAmt = Number(reportData.taxAmount ?? 0);
                  const netP = Number(reportData.netProfit ?? pbt - tAmt);
                  const netMargin = grossRev > 0 ? (netP / grossRev) * 100 : 0;
                  const expenseRatio = grossRev > 0 ? (totExp / grossRev) * 100 : 0;
                  const payrollRatio = grossRev > 0 ? ((totSal + totAdv) / grossRev) * 100 : 0;
                  const topExpenseCat = reportData.expensesByCategory?.[0];
                  const statusDot =
                    netP > 0 ? 'bg-emerald-500' : netP === 0 ? 'bg-amber-500' : 'bg-rose-500';
                  const statusText =
                    netP > 0
                      ? t.acctStatusProfitable
                      : netP === 0
                        ? t.acctStatusBreakeven
                        : t.acctStatusDeficit;
                  const statusColor =
                    netP > 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : netP === 0
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-rose-600 dark:text-rose-400';
                  const maxScale = Math.max(grossRev, totDed + tAmt, 1);

                  return (
                    <div className="space-y-4">
                      {/* Admin Tax Percent Controls + Financial Health Header */}
                      <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl border border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)]">
                        <div className="flex items-center gap-2.5">
                          <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${statusDot}`} />
                          <div>
                            <div className={`text-sm font-extrabold ${statusColor}`}>
                              {statusText}
                            </div>
                            <div className="text-[11px] font-semibold text-[var(--theme-text-muted)]">
                              {t.acctSmartAnalysisTitle} · {t.acctNetMargin}:{' '}
                              <span className="tabular-nums font-bold">
                                {netMargin.toFixed(1)}%
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-end gap-2">
                          <div>
                            <label className="block text-[11px] font-bold text-[var(--theme-text-muted)] mb-1">
                              {t.taxRateLabel}
                            </label>
                            <input
                              type="number"
                              min={0}
                              max={100}
                              step={0.5}
                              value={taxPercentInput}
                              onChange={(e) => setTaxPercentInput(e.target.value)}
                              className="hotel-input w-24 px-2.5 py-1.5 text-center text-xs sm:text-sm font-extrabold tabular-nums"
                            />
                          </div>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleSaveTaxPercent()}
                            className="btn-grad-primary px-4 py-2 min-h-[36px] text-xs font-extrabold whitespace-nowrap"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>{t.taxSaveBtn}</span>
                          </button>
                        </div>
                      </div>

                      {/* Executive 4 KPI Strip */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-center">
                        <div className="p-3.5 rounded-xl border border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)]">
                          <div className="text-xs font-bold text-[var(--theme-text-muted)]">
                            {t.acctGrossRevenue}
                          </div>
                          <div className="text-lg font-extrabold text-[var(--theme-accent-primary)] tabular-nums mt-1">
                            {grossRev.toLocaleString()} {t.currencyIqd}
                          </div>
                        </div>
                        <div className="p-3.5 rounded-xl border border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)]">
                          <div className="text-xs font-bold text-[var(--theme-text-muted)]">
                            {t.acctTotalDeductions}
                          </div>
                          <div className="text-lg font-extrabold text-rose-600 dark:text-rose-400 tabular-nums mt-1">
                            {totDed.toLocaleString()} {t.currencyIqd}
                          </div>
                        </div>
                        <div className="p-3.5 rounded-xl border border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)]">
                          <div className="text-xs font-bold text-[var(--theme-text-muted)]">
                            {tf('acctTaxDeducted', { rate: tPct })}
                          </div>
                          <div className="text-lg font-extrabold text-amber-600 dark:text-amber-400 tabular-nums mt-1">
                            {tAmt.toLocaleString()} {t.currencyIqd}
                          </div>
                        </div>
                        <div
                          className={`p-3.5 rounded-xl border ${
                            netP >= 0
                              ? 'border-emerald-500/50 bg-emerald-50/70 dark:bg-emerald-950/30'
                              : 'border-rose-500/50 bg-rose-50/70 dark:bg-rose-950/30'
                          }`}
                        >
                          <div
                            className={`text-xs font-bold ${
                              netP >= 0
                                ? 'text-emerald-700 dark:text-emerald-300'
                                : 'text-rose-700 dark:text-rose-300'
                            }`}
                          >
                            {t.acctFinalNetProfit}
                          </div>
                          <div
                            className={`text-lg font-extrabold tabular-nums mt-1 ${
                              netP >= 0
                                ? 'text-emerald-700 dark:text-emerald-300'
                                : 'text-rose-700 dark:text-rose-300'
                            }`}
                          >
                            {netP.toLocaleString()} {t.currencyIqd}
                          </div>
                        </div>
                      </div>

                      {/* Income Statement Waterfall + Smart Indicators */}
                      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                        <div className="lg:col-span-7 overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-[var(--app-surface)]">
                          <div className="px-4 py-2.5 bg-[#0f172a] text-white text-xs font-extrabold">
                            {t.acctIncomeStatementTitle}
                          </div>
                          <table className="w-full text-xs sm:text-sm">
                            <tbody className="divide-y divide-[var(--theme-border-soft)]">
                              <tr>
                                <td className="py-2.5 px-4 font-bold">{t.acctGrossRevenue}</td>
                                <td className="py-2.5 px-4 text-end font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
                                  + {grossRev.toLocaleString()} {t.currencyIqd}
                                </td>
                              </tr>
                              <tr>
                                <td className="py-2.5 px-4 text-[var(--theme-text-muted)] font-semibold">
                                  {t.acctTotalExpenses}
                                </td>
                                <td className="py-2.5 px-4 text-end font-bold text-rose-600 dark:text-rose-400 tabular-nums">
                                  - {totExp.toLocaleString()} {t.currencyIqd}
                                </td>
                              </tr>
                              <tr>
                                <td className="py-2.5 px-4 text-[var(--theme-text-muted)] font-semibold">
                                  {t.acctTotalSalaries} ({(appState.employees || []).length})
                                </td>
                                <td className="py-2.5 px-4 text-end font-bold text-orange-600 dark:text-orange-400 tabular-nums">
                                  - {totSal.toLocaleString()} {t.currencyIqd}
                                </td>
                              </tr>
                              <tr>
                                <td className="py-2.5 px-4 text-[var(--theme-text-muted)] font-semibold">
                                  {t.acctTotalAdvances}
                                </td>
                                <td className="py-2.5 px-4 text-end font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                                  - {totAdv.toLocaleString()} {t.currencyIqd}
                                </td>
                              </tr>
                              <tr className="bg-[var(--theme-surface-light)] font-extrabold">
                                <td className="py-2.5 px-4">{t.acctProfitBeforeTax}</td>
                                <td className="py-2.5 px-4 text-end tabular-nums">
                                  {pbt.toLocaleString()} {t.currencyIqd}
                                </td>
                              </tr>
                              <tr>
                                <td className="py-2.5 px-4 font-semibold text-amber-700 dark:text-amber-300">
                                  {tf('acctTaxDeducted', { rate: tPct })}
                                </td>
                                <td className="py-2.5 px-4 text-end font-bold text-amber-700 dark:text-amber-300 tabular-nums">
                                  - {tAmt.toLocaleString()} {t.currencyIqd}
                                </td>
                              </tr>
                              <tr className="bg-[#0f172a] text-white font-extrabold text-sm">
                                <td className="py-3 px-4">{t.acctFinalNetProfit}</td>
                                <td className="py-3 px-4 text-end tabular-nums">
                                  {netP.toLocaleString()} {t.currencyIqd}
                                </td>
                              </tr>
                            </tbody>
                          </table>
                        </div>

                        {/* Smart Accounting Ratios & Breakdown */}
                        <div className="lg:col-span-5 rounded-xl border border-[var(--theme-border-soft)] bg-[var(--theme-surface-light)] p-4 space-y-3.5">
                          <h6 className="font-extrabold text-xs text-[var(--theme-text-main)] mb-0">
                            {t.acctSmartAnalysisTitle}
                          </h6>

                          {/* Visual Composition Bar */}
                          <div className="space-y-1.5">
                            <div className="w-full h-3 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden flex">
                              {totExp > 0 && (
                                <div
                                  style={{ width: `${Math.min(100, (totExp / maxScale) * 100)}%` }}
                                  className="bg-rose-500 h-full"
                                />
                              )}
                              {totSal > 0 && (
                                <div
                                  style={{ width: `${Math.min(100, (totSal / maxScale) * 100)}%` }}
                                  className="bg-orange-500 h-full"
                                />
                              )}
                              {totAdv > 0 && (
                                <div
                                  style={{ width: `${Math.min(100, (totAdv / maxScale) * 100)}%` }}
                                  className="bg-amber-500 h-full"
                                />
                              )}
                              {tAmt > 0 && (
                                <div
                                  style={{ width: `${Math.min(100, (tAmt / maxScale) * 100)}%` }}
                                  className="bg-slate-500 h-full"
                                />
                              )}
                              {netP > 0 && (
                                <div
                                  style={{ width: `${Math.min(100, (netP / maxScale) * 100)}%` }}
                                  className="bg-emerald-500 h-full"
                                />
                              )}
                            </div>
                            <div className="flex flex-wrap gap-x-3 gap-y-1 text-[10px] font-bold text-[var(--theme-text-muted)]">
                              <span className="inline-flex items-center gap-1">
                                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                                {t.acctFinalNetProfit}
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <span className="w-2 h-2 rounded-full bg-rose-500" />
                                {t.acctTotalExpenses}
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <span className="w-2 h-2 rounded-full bg-orange-500" />
                                {t.acctTotalSalaries}
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <span className="w-2 h-2 rounded-full bg-amber-500" />
                                {t.acctTotalAdvances}
                              </span>
                            </div>
                          </div>

                          <div className="divide-y divide-[var(--theme-border-soft)] text-xs">
                            <div className="flex justify-between py-2">
                              <span className="font-semibold text-[var(--theme-text-muted)]">
                                {t.acctNetMargin}
                              </span>
                              <span className="font-extrabold tabular-nums">
                                {netMargin.toFixed(1)}%
                              </span>
                            </div>
                            <div className="flex justify-between py-2">
                              <span className="font-semibold text-[var(--theme-text-muted)]">
                                {t.acctExpenseRatio}
                              </span>
                              <span className="font-extrabold tabular-nums">
                                {expenseRatio.toFixed(1)}%
                              </span>
                            </div>
                            <div className="flex justify-between py-2">
                              <span className="font-semibold text-[var(--theme-text-muted)]">
                                {t.acctPayrollRatio}
                              </span>
                              <span className="font-extrabold tabular-nums">
                                {payrollRatio.toFixed(1)}%
                              </span>
                            </div>
                            <div className="flex justify-between py-2">
                              <span className="font-semibold text-[var(--theme-text-muted)]">
                                {t.acctTopExpenseCat}
                              </span>
                              <span className="font-extrabold tabular-nums">
                                {topExpenseCat
                                  ? `${topExpenseCat.category} (${topExpenseCat.totalAmount.toLocaleString()} ${t.currencyIqd})`
                                  : '—'}
                              </span>
                            </div>
                            {Number(reportData.activeAdvanceTotal || 0) > 0 && (
                              <div className="flex justify-between py-2">
                                <span className="font-semibold text-[var(--theme-text-muted)]">
                                  {t.acctAdvanceNote}
                                </span>
                                <span className="font-extrabold text-sky-600 dark:text-sky-400 tabular-nums">
                                  {Number(reportData.activeAdvanceTotal || 0).toLocaleString()}{' '}
                                  {t.currencyIqd}
                                </span>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })()
              )}
            </div>
          </div>
        </div>
      )}

      {/* Off-screen PNG capture templates for Revenue, Employee Profits & Net Profit Reports */}
      {reportData && (
        <div className="fixed -left-[9999px] top-0 pointer-events-none" aria-hidden="true">
          <div ref={reportCaptureRef} dir={docI18n.dir} className="report-capture-card">
            <UnifiedPrintHeader
              lang={docLang}
              brand={brand}
              title={docI18n.t.printCheckoutHeader}
              subtitle={docI18n.tf('printPeriodLine', { from: repFrom, to: repTo })}
              compact
              logoOnly
            />
            {reportData.paymentSummary && (
              <div className="grid grid-cols-6 gap-2 mb-4 text-center text-[11px]">
                {PAYMENT_KEYS.map((k) => (
                  <div
                    key={k}
                    className="border border-slate-300 rounded-lg p-1.5 bg-slate-50"
                  >
                    <div className="font-bold text-slate-600">{docI18n.trPayment(k)}</div>
                    <div className="font-extrabold tabular-nums">
                      {(reportData.paymentSummary?.[k] || 0).toLocaleString()}{' '}
                      {docI18n.t.currencyIqd}
                    </div>
                  </div>
                ))}
              </div>
            )}
            <table className="w-full border-collapse text-xs text-center">
              <thead>
                <tr className="bg-slate-900 text-white">
                  <th className="p-2 border border-slate-900">
                    {docI18n.t.adminColRoomShort}
                  </th>
                  <th className="p-2 border border-slate-900">
                    {docI18n.t.adminColOccShort}
                  </th>
                  <th className="p-2 border border-slate-900">
                    {docI18n.t.adminColAmtShort}
                  </th>
                </tr>
              </thead>
              <tbody>
                {reportData.rooms.map((row) => (
                  <tr key={row.room}>
                    <td className="p-2 border border-slate-300 font-bold">{row.room}</td>
                    <td className="p-2 border border-slate-300 tabular-nums">{row.count}</td>
                    <td className="p-2 border border-slate-300 tabular-nums">
                      {row.totalAmount.toLocaleString()} {docI18n.t.currencyDinar}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-slate-200 font-extrabold">
                  <td className="p-2 border border-slate-400">
                    {docI18n.t.adminTotalShort}
                  </td>
                  <td className="p-2 border border-slate-400 tabular-nums">
                    {reportData.grandTotalCount}
                  </td>
                  <td className="p-2 border border-slate-400 tabular-nums">
                    {reportData.grandTotalAmount.toLocaleString()} {docI18n.t.currencyDinar}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          <div ref={employeeReportCaptureRef} dir={docI18n.dir} className="report-capture-card">
            <UnifiedPrintHeader
              lang={docLang}
              brand={brand}
              title={docI18n.t.printEmpProfitsHeader}
              subtitle={docI18n.tf('printPeriodLine', { from: repFrom, to: repTo })}
              compact
              logoOnly
            />
            <div className="grid grid-cols-3 gap-2 mb-4 text-center text-xs">
              <div className="border border-slate-300 rounded-lg p-2 bg-slate-50">
                <div className="font-bold text-slate-600">{docI18n.t.adminActiveStaffKpi}</div>
                <div className="font-extrabold tabular-nums mt-0.5">
                  {(reportData.employees || []).length}
                </div>
              </div>
              <div className="border border-slate-300 rounded-lg p-2 bg-slate-50">
                <div className="font-bold text-slate-600">{docI18n.t.adminTotalOpsKpi}</div>
                <div className="font-extrabold tabular-nums mt-0.5">
                  {reportData.grandTotalCount}
                </div>
              </div>
              <div className="border border-emerald-600 rounded-lg p-2 bg-emerald-50 text-emerald-900">
                <div className="font-bold">{docI18n.t.adminTotalProfitsKpi}</div>
                <div className="font-extrabold tabular-nums mt-0.5">
                  {reportData.grandTotalAmount.toLocaleString()} {docI18n.t.currencyIqd}
                </div>
              </div>
            </div>
            <table className="w-full border-collapse text-xs text-center">
              <thead>
                <tr className="bg-slate-900 text-white">
                  <th className="p-2 border border-slate-900 w-10">#</th>
                  <th className="p-2 border border-slate-900">{docI18n.t.printColEmpName}</th>
                  <th className="p-2 border border-slate-900">{docI18n.t.printColEmpOps}</th>
                  <th className="p-2 border border-slate-900">{docI18n.trPayment('نقدي')}</th>
                  <th className="p-2 border border-slate-900">{docI18n.t.printColEmpOtherPay}</th>
                  <th className="p-2 border border-slate-900">{docI18n.t.acctEmpSalaryCol}</th>
                  <th className="p-2 border border-slate-900">{docI18n.t.acctEmpAdvancesCol}</th>
                  <th className="p-2 border border-slate-900">{docI18n.t.acctEmpLeavesCol}</th>
                  <th className="p-2 border border-slate-900">{docI18n.t.printColEmpEarned}</th>
                </tr>
              </thead>
              <tbody>
                {(reportData.employees || []).map((emp, idx) => {
                  const cashVal = Number(emp.byPayment?.['نقدي'] || 0);
                  const otherVal = Math.max(0, emp.totalAmount - cashVal);
                  return (
                    <tr key={emp.name}>
                      <td className="p-2 border border-slate-300 tabular-nums font-semibold text-slate-600">
                        {idx + 1}
                      </td>
                      <td className="p-2 border border-slate-300 font-bold">{emp.name}</td>
                      <td className="p-2 border border-slate-300 tabular-nums">{emp.count}</td>
                      <td className="p-2 border border-slate-300 tabular-nums">
                        {cashVal.toLocaleString()} {docI18n.t.currencyIqd}
                      </td>
                      <td className="p-2 border border-slate-300 tabular-nums">
                        {otherVal.toLocaleString()} {docI18n.t.currencyIqd}
                      </td>
                      <td className="p-2 border border-slate-300 tabular-nums">
                        {Number(emp.salary || 0).toLocaleString()} {docI18n.t.currencyIqd}
                      </td>
                      <td className="p-2 border border-slate-300 tabular-nums">
                        {Number(emp.advancesTotal || 0).toLocaleString()} {docI18n.t.currencyIqd}
                      </td>
                      <td className="p-2 border border-slate-300 tabular-nums">
                        {Number(emp.leaveDaysTotal || 0)}
                      </td>
                      <td className="p-2 border border-slate-300 tabular-nums font-extrabold text-emerald-800">
                        {emp.totalAmount.toLocaleString()} {docI18n.t.currencyDinar}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                {(() => {
                  const empList = reportData.employees || [];
                  const totalCash = empList.reduce(
                    (sum, emp) => sum + Number(emp.byPayment?.['نقدي'] || 0),
                    0
                  );
                  const totalOther = Math.max(0, reportData.grandTotalAmount - totalCash);
                  const totalSal = empList.reduce((sum, emp) => sum + Number(emp.salary || 0), 0);
                  const totalAdv = empList.reduce(
                    (sum, emp) => sum + Number(emp.advancesTotal || 0),
                    0
                  );
                  const totalLeaves = empList.reduce(
                    (sum, emp) => sum + Number(emp.leaveDaysTotal || 0),
                    0
                  );
                  return (
                    <tr className="bg-slate-200 font-extrabold">
                      <td colSpan={2} className="p-2 border border-slate-400">
                        {docI18n.t.printGrandTotalLabel}
                      </td>
                      <td className="p-2 border border-slate-400 tabular-nums">
                        {reportData.grandTotalCount}
                      </td>
                      <td className="p-2 border border-slate-400 tabular-nums">
                        {totalCash.toLocaleString()} {docI18n.t.currencyIqd}
                      </td>
                      <td className="p-2 border border-slate-400 tabular-nums">
                        {totalOther.toLocaleString()} {docI18n.t.currencyIqd}
                      </td>
                      <td className="p-2 border border-slate-400 tabular-nums">
                        {totalSal.toLocaleString()} {docI18n.t.currencyIqd}
                      </td>
                      <td className="p-2 border border-slate-400 tabular-nums">
                        {totalAdv.toLocaleString()} {docI18n.t.currencyIqd}
                      </td>
                      <td className="p-2 border border-slate-400 tabular-nums">{totalLeaves}</td>
                      <td className="p-2 border border-slate-400 tabular-nums text-emerald-900">
                        {reportData.grandTotalAmount.toLocaleString()} {docI18n.t.currencyDinar}
                      </td>
                    </tr>
                  );
                })()}
              </tfoot>
            </table>
          </div>

          <div ref={netProfitCaptureRef} dir={docI18n.dir} className="report-capture-card space-y-3">
            <UnifiedPrintHeader
              lang={docLang}
              brand={brand}
              title={docI18n.t.printNetProfitHeader}
              subtitle={docI18n.tf('printPeriodLine', { from: repFrom, to: repTo })}
              compact
              logoOnly
            />
            {(() => {
              const grossRev = Number(reportData.grandTotalAmount || 0);
              const totExp = Number(reportData.totalExpenses || 0);
              const totSal = Number(reportData.totalSalaries || 0);
              const totAdv = Number(reportData.totalAdvances || 0);
              const totDed = totExp + totSal + totAdv;
              const pbt = Number(reportData.profitBeforeTax ?? grossRev - totDed);
              const tPct = Number(reportData.taxPercent ?? appState.taxPercent ?? 0);
              const tAmt = Number(reportData.taxAmount ?? 0);
              const netP = Number(reportData.netProfit ?? pbt - tAmt);
              return (
                <>
                  <div className="grid grid-cols-4 gap-2 text-center text-xs">
                    <div className="border border-slate-300 rounded-lg p-2 bg-slate-50">
                      <div className="font-bold text-slate-600">{docI18n.t.acctGrossRevenue}</div>
                      <div className="font-extrabold tabular-nums mt-0.5">
                        {grossRev.toLocaleString()} {docI18n.t.currencyIqd}
                      </div>
                    </div>
                    <div className="border border-rose-300 rounded-lg p-2 bg-rose-50 text-rose-900">
                      <div className="font-bold">{docI18n.t.acctTotalDeductions}</div>
                      <div className="font-extrabold tabular-nums mt-0.5">
                        {totDed.toLocaleString()} {docI18n.t.currencyIqd}
                      </div>
                    </div>
                    <div className="border border-amber-400 rounded-lg p-2 bg-amber-50 text-amber-900">
                      <div className="font-bold">
                        {docI18n.tf('acctTaxDeducted', { rate: tPct })}
                      </div>
                      <div className="font-extrabold tabular-nums mt-0.5">
                        {tAmt.toLocaleString()} {docI18n.t.currencyIqd}
                      </div>
                    </div>
                    <div className="border border-emerald-600 rounded-lg p-2 bg-emerald-50 text-emerald-900">
                      <div className="font-bold">{docI18n.t.acctFinalNetProfit}</div>
                      <div className="font-extrabold tabular-nums mt-0.5">
                        {netP.toLocaleString()} {docI18n.t.currencyIqd}
                      </div>
                    </div>
                  </div>
                  <table className="w-full border-collapse text-xs">
                    <tbody>
                      <tr className="bg-slate-50">
                        <td className="p-2 border border-slate-300 font-bold">
                          {docI18n.t.acctGrossRevenue}
                        </td>
                        <td className="p-2 border border-slate-300 text-end font-extrabold text-emerald-800 tabular-nums">
                          + {grossRev.toLocaleString()} {docI18n.t.currencyIqd}
                        </td>
                      </tr>
                      <tr>
                        <td className="p-2 border border-slate-300 font-semibold">
                          {docI18n.t.acctTotalExpenses}
                        </td>
                        <td className="p-2 border border-slate-300 text-end font-bold text-rose-700 tabular-nums">
                          - {totExp.toLocaleString()} {docI18n.t.currencyIqd}
                        </td>
                      </tr>
                      <tr>
                        <td className="p-2 border border-slate-300 font-semibold">
                          {docI18n.t.acctTotalSalaries}
                        </td>
                        <td className="p-2 border border-slate-300 text-end font-bold text-rose-700 tabular-nums">
                          - {totSal.toLocaleString()} {docI18n.t.currencyIqd}
                        </td>
                      </tr>
                      <tr>
                        <td className="p-2 border border-slate-300 font-semibold">
                          {docI18n.t.acctTotalAdvances}
                        </td>
                        <td className="p-2 border border-slate-300 text-end font-bold text-rose-700 tabular-nums">
                          - {totAdv.toLocaleString()} {docI18n.t.currencyIqd}
                        </td>
                      </tr>
                      <tr className="bg-slate-100 font-extrabold">
                        <td className="p-2 border border-slate-400">
                          {docI18n.t.acctProfitBeforeTax}
                        </td>
                        <td className="p-2 border border-slate-400 text-end tabular-nums">
                          {pbt.toLocaleString()} {docI18n.t.currencyIqd}
                        </td>
                      </tr>
                      <tr>
                        <td className="p-2 border border-slate-300 font-semibold text-amber-800">
                          {docI18n.tf('acctTaxDeducted', { rate: tPct })}
                        </td>
                        <td className="p-2 border border-slate-300 text-end font-bold text-amber-800 tabular-nums">
                          - {tAmt.toLocaleString()} {docI18n.t.currencyIqd}
                        </td>
                      </tr>
                      <tr className="bg-slate-900 text-white font-extrabold text-sm">
                        <td className="p-2.5 border border-slate-900">
                          {docI18n.t.acctFinalNetProfit}
                        </td>
                        <td className="p-2.5 border border-slate-900 text-end tabular-nums">
                          {netP.toLocaleString()} {docI18n.t.currencyIqd}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
};

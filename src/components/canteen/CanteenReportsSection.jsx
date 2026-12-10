import React, { useState, useMemo } from 'react';
import { 
  FileText, 
  Search, 
  Filter, 
  Download, 
  Printer, 
  TrendingUp, 
  Banknote, 
  CreditCard, 
  ShieldAlert, 
  Boxes, 
  Package, 
  FileSpreadsheet, 
  Calendar, 
  CalendarRange,
  Clock, 
  CheckCircle2, 
  X, 
  Eye, 
  UserCheck, 
  Receipt,
  Store,
  Tag,
  ArrowUpDown,
  RotateCcw,
  Info,
  Calculator,
  Ban,
  Trash2,
  AlertTriangle
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import CanteenZReadingModal from './CanteenZReadingModal';
import CanteenFinancialReportsView from './reports/CanteenFinancialReportsView';

export default function CanteenReportsSection({ onShowReceipt, onShowGatePass }) {
  const { 
    canteenReceipts = [], 
    personalPurchaseOrders = [], 
    canteenVoidLogs = [], 
    canteenGatePasses = [], 
    canteenZReadings = [],
    canteenDrawer = { balance: 0, transactions: [] },
    canteenInventory = [],
    staffList = [],
    cashLoans = [],
    cashAdvances = [],
    adminVoidCanteenReceipt,
    resetCanteenTransactions,
    currentUser,
    isCanteen,
    isHR,
    isITAdmin,
    isSuperAdmin
  } = useApp();

  const canResetReports = !currentUser || isCanteen || isHR || isITAdmin || isSuperAdmin;

  // Filters & State
  const [activeTabFilter, setActiveTabFilter] = useState('ALL'); // 'ALL' | 'SALES' | 'SALARY_DEDUCTION' | 'POS' | 'VOIDS' | 'GATE_PASSES' | 'Z_READINGS'
  const [searchQuery, setSearchQuery] = useState('');
  const [datePreset, setDatePreset] = useState('ALL'); // 'ALL' | 'TODAY' | 'YESTERDAY' | 'WEEK' | 'MONTH' | 'CUSTOM'
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [selectedReceiptDetail, setSelectedReceiptDetail] = useState(null);
  const [selectedZReadingDate, setSelectedZReadingDate] = useState(null);
  const [showZReadingModal, setShowZReadingModal] = useState(false);
  const [showResetReportModal, setShowResetReportModal] = useState(false);
  const [isResettingReport, setIsResettingReport] = useState(false);

  // Void modal state for Canteen Reports
  const [reportVoidItem, setReportVoidItem] = useState(null);
  const [reportVoidReason, setReportVoidReason] = useState('');
  const [reportRestoreStock, setReportRestoreStock] = useState(true);
  const [reportAdjustDrawer, setReportAdjustDrawer] = useState(true);

  // Compute unified transactions array with Effective Claimed Date support
  const unifiedTransactions = useMemo(() => {
    const list = [];

    // 1. POS Receipts
    canteenReceipts.forEach(r => {
      const meta = (r.metadata && typeof r.metadata === 'object') ? r.metadata : {};
      const orig = (meta.originalReceipt && typeof meta.originalReceipt === 'object') ? meta.originalReceipt : {};
      const isSalaryDed = r.paymentMethod === 'Salary Deduction';
      const isLate = Boolean(r.isLateEncoded ?? orig.isLateEncoded ?? meta.isLateEncoded);
      // Preserve actual transaction date from DB timestamp / originalReceipt (never default to today's date when historical timestamp exists)
      const baseDate = r.date || r.timestamp || orig.date || r.actualEncodedAt || orig.actualEncodedAt || r.created_at;
      // Core requirement: When it is late encoded, use the date when it was claimed by customer, not actual encoding time
      const claimed = r.claimedDate || r.claimedAt || orig.claimedDate || meta.claimedDate || (isLate ? baseDate : null);
      const effectiveDate = isLate && claimed 
        ? claimed 
        : baseDate;
      const actualEntryAt = r.actualEncodedAt || orig.actualEncodedAt || meta.actualEncodedAt || r.timestamp || r.date || r.created_at;

      const isITAction = r.status === 'VOIDED' || Boolean(r.unvoidedBy) || (r.voidedBy && r.voidedBy.toLowerCase().includes('it')) || (r.cashierName && r.cashierName.toLowerCase().includes('it'));

      list.push({
        id: r.receiptNo,
        timestamp: baseDate,
        effectiveDate,
        isLateEncoded: isLate,
        claimedDate: claimed,
        actualEncodedAt: actualEntryAt,
        lateReason: r.lateReason || orig.lateReason || meta.lateReason || null,
        type: isSalaryDed ? 'Salary Deduction (Coop Auto)' : 'POS Cash Sale',
        category: 'SALE',
        reference: r.receiptNo,
        customerName: r.customerName || orig.customerName || r.staffName || r.staff_name || 'Walk-in Customer',
        staffId: r.staffId || orig.staffId || r.staff_id,
        paymentMethod: r.paymentMethod,
        orderType: r.orderType || orig.orderType || meta.orderType || 'Dine In',
        amount: r.total || 0,
        itemsSummary: r.items?.map(i => `${i.quantity}x ${i.name}`).join(', ') || 'N/A',
        itemsCount: r.items?.reduce((acc, i) => acc + (i.quantity || 1), 0) || 0,
        cashier: r.cashierName || orig.cashierName || r.cashier_name || 'Canteen Cashier',
        status: r.status || orig.status || 'COMPLETED',
        isITAdminAction: isITAction,
        rawRecord: r,
        gatePassNo: r.gatePassNo || orig.gatePassNo || meta.gatePassNo || null
      });
    });

    // 2. Personal Purchase Orders (Manufactured Goods)
    personalPurchaseOrders.forEach(po => {
      const isLate = !!po.isLateEncoded;
      const claimed = po.claimedDate || po.claimedAt;
      const effectiveDate = (isLate && claimed) ? claimed : (po.orderDate || new Date().toISOString());

      list.push({
        id: po.id,
        timestamp: po.orderDate || new Date().toISOString(),
        effectiveDate,
        isLateEncoded: isLate,
        claimedDate: claimed || null,
        actualEncodedAt: po.orderDate,
        lateReason: po.lateReason || null,
        type: 'Personal Purchase Order (Mfg)',
        category: 'PO',
        reference: po.poNumber,
        customerName: po.staffName,
        staffId: po.staffId,
        paymentMethod: po.paymentMethod === 'cash' ? 'Cash' : 'Salary Deduction (Coop Auto)',
        orderType: 'Mfg Goods PO',
        amount: po.totalAmount || 0,
        itemsSummary: po.items?.map(i => `${i.quantity}x ${i.name}`).join(', ') || 'N/A',
        itemsCount: po.items?.reduce((acc, i) => acc + (i.quantity || 1), 0) || 0,
        cashier: po.fulfilledBy || 'Canteen Hub',
        status: po.status || 'Fulfilled',
        isITAdminAction: false,
        rawRecord: po
      });
    });

    // 3. Supervisor Voids
    canteenVoidLogs.forEach(v => {
      const isITVoid = (v.voidedBy && v.voidedBy.toLowerCase().includes('it')) || 
                       (v.authMethod && v.authMethod.toLowerCase().includes('it')) || 
                       (v.authRole && v.authRole.toLowerCase().includes('it'));

      list.push({
        id: v.id,
        timestamp: v.timestamp,
        effectiveDate: v.timestamp,
        isLateEncoded: false,
        claimedDate: null,
        actualEncodedAt: v.timestamp,
        lateReason: null,
        type: v.type === 'FULL_TRANSACTION_VOID' ? 'Full Order Void' : 'Line Item Void',
        category: 'VOID',
        reference: v.id.slice(-10),
        customerName: 'System Void Audit',
        paymentMethod: 'Reversed',
        orderType: 'Void Record',
        amount: -(v.amount || 0),
        itemsSummary: v.itemName || v.items?.map(i => `${i.quantity}x ${i.name}`).join(', ') || 'Voided item',
        itemsCount: v.quantity || v.itemCount || 1,
        cashier: v.voidedBy || 'Supervisor',
        status: 'VOIDED',
        isITAdminAction: isITVoid,
        reason: v.reason,
        rawRecord: v
      });
    });

    // 4. Gate Passes
    canteenGatePasses.forEach(gp => {
      const isLate = !!gp.isLateEncoded;
      const claimed = gp.claimedDate;
      const effectiveDate = (isLate && claimed) ? claimed : gp.date;

      list.push({
        id: gp.id,
        timestamp: gp.date,
        effectiveDate,
        isLateEncoded: isLate,
        claimedDate: claimed || null,
        actualEncodedAt: gp.actualEncodedAt || gp.date,
        lateReason: gp.lateReason || null,
        type: 'Gate Pass',
        category: 'GATE_PASS',
        reference: gp.gatePassNo,
        customerName: gp.staffName,
        staffId: gp.staffId,
        paymentMethod: gp.paymentMethod || 'Cash',
        orderType: 'Gate Pass',
        amount: gp.totalAmount || 0,
        itemsSummary: gp.items?.map(i => `${i.quantity}x ${i.name}`).join(', ') || 'Grocery Goods',
        itemsCount: gp.items?.reduce((acc, i) => acc + (i.quantity || 1), 0) || 0,
        cashier: gp.issuedBy || 'Gate Issuer',
        status: gp.gateStatus || 'Issued',
        isITAdminAction: gp.securityGuard?.toLowerCase().includes('it') || gp.issuedBy?.toLowerCase().includes('it'),
        rawRecord: gp
      });
    });

    // 5. Canteen Cash Drawer & IT Admin Register Entries
    (canteenDrawer?.transactions || []).forEach(tx => {
      const txType = tx.type || tx.transaction_type || 'TRANSACTION';
      const txDate = tx.timestamp || tx.created_at;
      const isVoidRefund = txType === 'VOID_REFUND';
      const isIT = (tx.operator || tx.performedBy || '').toLowerCase().includes('it') ||
                   (tx.operator || tx.performedBy || '').toLowerCase().includes('patagnan') ||
                   (tx.operator || tx.performedBy || '').toLowerCase().includes('admin');

      list.push({
        id: tx.id,
        timestamp: txDate,
        effectiveDate: txDate,
        isLateEncoded: false,
        claimedDate: null,
        actualEncodedAt: txDate,
        lateReason: null,
        type: `Cash Drawer: ${txType.replace(/_/g, ' ')}`,
        category: 'DRAWER',
        reference: tx.receiptNo || tx.reference_id || tx.id?.slice(-10) || 'DRAWER-TX',
        customerName: tx.operator || tx.performedBy || 'Cash Drawer System',
        staffId: null,
        paymentMethod: 'Cash Fund',
        orderType: txType || 'Drawer',
        amount: Number(tx.amount) || 0,
        itemsSummary: tx.description || tx.note || `Drawer Fund: ${txType.replace(/_/g, ' ')}`,
        itemsCount: 1,
        cashier: tx.operator || tx.performedBy || 'Cashier / IT Admin',
        status: isVoidRefund ? 'REFUND' : 'POSTED',
        isITAdminAction: isIT,
        rawRecord: tx
      });
    });

    // Sort by effective claimed date descending
    return list.sort((a, b) => new Date(b.effectiveDate || b.timestamp) - new Date(a.effectiveDate || a.timestamp));
  }, [canteenReceipts, personalPurchaseOrders, canteenVoidLogs, canteenGatePasses, canteenDrawer]);

  // Date range preset handlers
  const handleApplyPreset = (preset) => {
    setDatePreset(preset);
    const now = new Date();
    if (preset === 'ALL') {
      setStartDate('');
      setEndDate('');
    } else if (preset === 'TODAY') {
      const todayStr = now.toISOString().slice(0, 10);
      setStartDate(todayStr);
      setEndDate(todayStr);
    } else if (preset === 'YESTERDAY') {
      const yest = new Date(now.getTime() - 24 * 60 * 60 * 1000);
      const yestStr = yest.toISOString().slice(0, 10);
      setStartDate(yestStr);
      setEndDate(yestStr);
    } else if (preset === 'WEEK') {
      const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      setStartDate(sevenDaysAgo.toISOString().slice(0, 10));
      setEndDate(now.toISOString().slice(0, 10));
    } else if (preset === 'MONTH') {
      const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
      setStartDate(firstDay.toISOString().slice(0, 10));
      setEndDate(now.toISOString().slice(0, 10));
    }
  };

  const handleCustomStartDateChange = (val) => {
    setStartDate(val);
    setDatePreset('CUSTOM');
  };

  const handleCustomEndDateChange = (val) => {
    setEndDate(val);
    setDatePreset('CUSTOM');
  };

  const handleClearDateRange = () => {
    setDatePreset('ALL');
    setStartDate('');
    setEndDate('');
  };

  // Filtered List based on Tabs, Date Range (Effective Claim Date), and Search Query
  const filteredList = useMemo(() => {
    return unifiedTransactions.filter(item => {
      // 1. Tab filter
      if (activeTabFilter === 'SALES' && item.category !== 'SALE') return false;
      if (activeTabFilter === 'SALARY_DEDUCTION' && (item.category !== 'SALE' || item.paymentMethod !== 'Salary Deduction')) return false;
      if (activeTabFilter === 'POS' && item.category !== 'PO') return false;
      if (activeTabFilter === 'VOIDS' && item.category !== 'VOID') return false;
      if (activeTabFilter === 'GATE_PASSES' && item.category !== 'GATE_PASS') return false;
      if (activeTabFilter === 'DRAWER' && item.category !== 'DRAWER') return false;
      if (activeTabFilter === 'IT_ADMIN') {
        const isIT = item.isITAdminAction || 
                     item.status === 'VOIDED' || 
                     item.category === 'DRAWER' ||
                     (item.cashier && item.cashier.toLowerCase().includes('it')) ||
                     (item.rawRecord?.voidedBy && item.rawRecord.voidedBy.toLowerCase().includes('it')) ||
                     Boolean(item.rawRecord?.unvoidedBy);
        if (!isIT) return false;
      }

      // 2. Date Range Filter:
      // Uses the customer claimed date when late encoded, otherwise standard transaction date
      const effectiveTime = new Date(item.effectiveDate || item.timestamp);
      
      if (startDate) {
        const start = new Date(`${startDate}T00:00:00`);
        if (!isNaN(start.getTime()) && effectiveTime < start) return false;
      }
      if (endDate) {
        const end = new Date(`${endDate}T23:59:59.999`);
        if (!isNaN(end.getTime()) && effectiveTime > end) return false;
      }

      // 3. Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesRef = item.reference?.toLowerCase().includes(q);
        const matchesCust = item.customerName?.toLowerCase().includes(q);
        const matchesCashier = item.cashier?.toLowerCase().includes(q);
        const matchesItems = item.itemsSummary?.toLowerCase().includes(q);
        const matchesType = item.type?.toLowerCase().includes(q);
        const matchesReason = item.lateReason?.toLowerCase().includes(q);
        return matchesRef || matchesCust || matchesCashier || matchesItems || matchesType || matchesReason;
      }

      return true;
    });
  }, [unifiedTransactions, activeTabFilter, startDate, endDate, searchQuery]);

  // Aggregate Metrics based on the active filtered transactions (responsive to Date Range)
  const metrics = useMemo(() => {
    const validSales = filteredList.filter(r => r.category === 'SALE' && r.status !== 'VOIDED');
    const totalSales = validSales.reduce((acc, r) => acc + (r.amount || 0), 0);
    const cashSales = validSales.filter(r => r.paymentMethod === 'Cash').reduce((acc, r) => acc + (r.amount || 0), 0);
    const salaryDeductions = validSales.filter(r => r.paymentMethod === 'Salary Deduction').reduce((acc, r) => acc + (r.amount || 0), 0);
    const totalItems = validSales.reduce((acc, r) => acc + (r.itemsCount || 0), 0);
    const totalVoids = filteredList.filter(r => r.category === 'VOID').reduce((acc, v) => acc + Math.abs(v.amount || 0), 0);
    const voidsCount = filteredList.filter(r => r.category === 'VOID').length;
    const gatePassesCount = filteredList.filter(r => r.category === 'GATE_PASS').length;
    const itAdminActionsCount = unifiedTransactions.filter(t => 
      t.isITAdminAction || t.status === 'VOIDED' || t.category === 'DRAWER' ||
      (t.cashier && t.cashier.toLowerCase().includes('it')) ||
      (t.rawRecord?.voidedBy && t.rawRecord.voidedBy.toLowerCase().includes('it'))
    ).length;
    const drawerTransactionsCount = unifiedTransactions.filter(t => t.category === 'DRAWER').length;

    return {
      totalSales,
      cashSales,
      salaryDeductions,
      totalTransactions: validSales.length,
      totalItems,
      totalVoids,
      voidsCount,
      gatePassesCount,
      itAdminActionsCount,
      drawerTransactionsCount
    };
  }, [filteredList, unifiedTransactions]);

  // Export to CSV with full Effective Claim Date and Late Encoding metadata
  const handleExportCSV = () => {
    const headers = [
      'Effective Claim Date',
      'Late Encoded?',
      'Actual Encoding Time',
      'Late Encoding Reason',
      'Reference / No.',
      'Record Type',
      'Customer / Staff Name',
      'Items Summary',
      'Payment Method',
      'Order Nature',
      'Total Amount (PHP)',
      'Cashier / Supervisor',
      'Status'
    ];

    const rows = filteredList.map(item => [
      `"${new Date(item.effectiveDate || item.timestamp).toLocaleDateString()}"`,
      `"${item.isLateEncoded ? 'YES' : 'NO'}"`,
      `"${new Date(item.actualEncodedAt || item.timestamp).toLocaleString()}"`,
      `"${(item.lateReason || '').replace(/"/g, '""')}"`,
      `"${item.reference || ''}"`,
      `"${item.type || ''}"`,
      `"${item.customerName || ''}"`,
      `"${(item.itemsSummary || '').replace(/"/g, '""')}"`,
      `"${item.paymentMethod || ''}"`,
      `"${item.orderType || ''}"`,
      item.amount?.toFixed(2) || '0.00',
      `"${item.cashier || ''}"`,
      `"${item.status || ''}"`
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    const dateTag = startDate && endDate ? `${startDate}_to_${endDate}` : new Date().toISOString().slice(0, 10);
    link.setAttribute('download', `canteen_transaction_report_${dateTag}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handlePrintReport = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      
      {/* Top Header & Report Actions */}
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 sm:p-6 text-white shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="p-3 rounded-2xl bg-slate-950 border border-slate-800 text-white shadow-inner">
            <FileSpreadsheet className="h-6 w-6 text-emerald-400" />
          </div>
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-lg sm:text-xl font-black tracking-tight text-white">
                Canteen System Reports &amp; Transaction Ledger
              </h2>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[10px] font-mono font-bold uppercase">
                Official Audit Log
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1 font-medium">
              Unified financial audit trail: POS sales, Coop auto-settled salary deductions, POs, gate passes, and supervisor voids.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setSelectedZReadingDate(null);
              setShowZReadingModal(true);
            }}
            className="h-10 px-4 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-black flex items-center gap-2 transition cursor-pointer shadow-md"
            title="Launch Daily Cashier Shift Closeout &amp; Z-Reading"
          >
            <Calculator className="h-4 w-4 text-slate-950" />
            <span>Shift Z-Reading</span>
          </button>

          <button
            type="button"
            onClick={handleExportCSV}
            className="h-10 px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold flex items-center gap-2 border border-slate-700 transition cursor-pointer"
            title="Export filtered records to CSV / Excel spreadsheet"
          >
            <Download className="h-4 w-4 text-slate-300" />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            onClick={handlePrintReport}
            className="h-10 px-4 rounded-xl bg-white hover:bg-slate-100 text-slate-950 text-xs font-extrabold flex items-center gap-2 transition cursor-pointer shadow-md"
            title="Print printable summary ledger"
          >
            <Printer className="h-4 w-4 text-slate-950" />
            <span>Print Report</span>
          </button>

          {canResetReports && (
            <button
              type="button"
              onClick={() => setShowResetReportModal(true)}
              className="h-10 px-3.5 rounded-xl bg-rose-600/90 hover:bg-rose-500 text-white text-xs font-extrabold flex items-center gap-2 border border-rose-500/60 transition cursor-pointer shadow-md"
              title="Reset Canteen Transaction Reports & Ledger"
            >
              <Trash2 className="h-4 w-4 text-white" />
              <span>Reset Report</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Financial & Audit Summary Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
        {/* Total Sales */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm space-y-1">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase tracking-wider">
            <span>Total Canteen Sales</span>
            <TrendingUp className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="text-xl sm:text-2xl font-black text-slate-950">
            ₱{metrics.totalSales.toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </div>
          <p className="text-[11px] text-slate-500 font-medium">
            {metrics.totalTransactions} sales · {metrics.totalItems} items sold
          </p>
        </div>

        {/* Cash Sales */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm space-y-1">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase tracking-wider">
            <span>Cash Tendered</span>
            <Banknote className="h-4 w-4 text-slate-700" />
          </div>
          <div className="text-xl sm:text-2xl font-black text-slate-950">
            ₱{metrics.cashSales.toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </div>
          <p className="text-[11px] text-slate-500 font-medium">
            Cash intake registered at counter
          </p>
        </div>

        {/* Salary Deductions (Coop Auto-Paid) */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm space-y-1">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase tracking-wider">
            <span>Salary Deductions</span>
            <CreditCard className="h-4 w-4 text-slate-700" />
          </div>
          <div className="text-xl sm:text-2xl font-black text-slate-950">
            ₱{metrics.salaryDeductions.toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </div>
          <p className="text-[11px] text-emerald-600 font-bold flex items-center gap-1">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Auto-Paid via Coop Payroll
          </p>
        </div>

        {/* Cash Drawer Fund (IT & Canteen) */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm space-y-1">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase tracking-wider">
            <span>Drawer Cash Fund</span>
            <Banknote className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="text-xl sm:text-2xl font-black text-emerald-700 font-mono">
            ₱{(canteenDrawer?.balance || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </div>
          <p className="text-[11px] text-purple-700 font-semibold flex items-center gap-1">
            <ShieldAlert className="h-3.5 w-3.5" />
            {metrics.drawerTransactionsCount} drawer logs &amp; float entries
          </p>
        </div>

        {/* Supervisor & IT Voids */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm space-y-1">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase tracking-wider">
            <span>Voids &amp; IT Audits</span>
            <ShieldAlert className="h-4 w-4 text-rose-600" />
          </div>
          <div className="text-xl sm:text-2xl font-black text-slate-950">
            ₱{metrics.totalVoids.toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </div>
          <p className="text-[11px] text-slate-500 font-medium">
            {metrics.voidsCount} voids · {metrics.itAdminActionsCount} IT actions
          </p>
        </div>
      </div>

      {/* Filter Action Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-3">
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          
          {/* Subtab Filter Buttons */}
          <div className="flex items-center gap-1 overflow-x-auto pb-1 md:pb-0">
            <button
              type="button"
              onClick={() => setActiveTabFilter('ALL')}
              className={`px-3 py-2 rounded-xl text-xs font-bold transition cursor-pointer shrink-0 ${
                activeTabFilter === 'ALL'
                  ? 'bg-slate-950 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              All Records ({unifiedTransactions.length})
            </button>

            <button
              type="button"
              onClick={() => setActiveTabFilter('IT_ADMIN')}
              className={`px-3 py-2 rounded-xl text-xs font-bold transition cursor-pointer shrink-0 flex items-center gap-1.5 ${
                activeTabFilter === 'IT_ADMIN'
                  ? 'bg-purple-900 text-white shadow-sm ring-2 ring-purple-400'
                  : 'bg-purple-50 text-purple-700 hover:bg-purple-100 border border-purple-200'
              }`}
              title="Transactions voided, adjusted, or touched by IT Admin"
            >
              <ShieldAlert className="h-3.5 w-3.5 text-purple-500" />
              <span>IT Admin Master Records ({metrics.itAdminActionsCount})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTabFilter('DRAWER')}
              className={`px-3 py-2 rounded-xl text-xs font-bold transition cursor-pointer shrink-0 flex items-center gap-1.5 ${
                activeTabFilter === 'DRAWER'
                  ? 'bg-emerald-900 text-white shadow-sm ring-2 ring-emerald-400'
                  : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-200'
              }`}
              title="Cash Drawer Fund, Floats, and Remittances"
            >
              <Banknote className="h-3.5 w-3.5 text-emerald-600" />
              <span>Cash Drawer Fund ({metrics.drawerTransactionsCount})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTabFilter('SALES')}
              className={`px-3 py-2 rounded-xl text-xs font-bold transition cursor-pointer shrink-0 ${
                activeTabFilter === 'SALES'
                  ? 'bg-slate-950 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              POS Sales Receipts ({canteenReceipts.length})
            </button>

            <button
              type="button"
              onClick={() => setActiveTabFilter('SALARY_DEDUCTION')}
              className={`px-3 py-2 rounded-xl text-xs font-bold transition cursor-pointer shrink-0 ${
                activeTabFilter === 'SALARY_DEDUCTION'
                  ? 'bg-slate-950 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              Salary Deductions (Coop Auto)
            </button>

            <button
              type="button"
              onClick={() => setActiveTabFilter('POS')}
              className={`px-3 py-2 rounded-xl text-xs font-bold transition cursor-pointer shrink-0 ${
                activeTabFilter === 'POS'
                  ? 'bg-slate-950 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              Personal POs ({personalPurchaseOrders.length})
            </button>

            <button
              type="button"
              onClick={() => setActiveTabFilter('VOIDS')}
              className={`px-3 py-2 rounded-xl text-xs font-bold transition cursor-pointer shrink-0 ${
                activeTabFilter === 'VOIDS'
                  ? 'bg-slate-950 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              Supervisor Voids ({canteenVoidLogs.length})
            </button>

            <button
              type="button"
              onClick={() => setActiveTabFilter('GATE_PASSES')}
              className={`px-3 py-2 rounded-xl text-xs font-bold transition cursor-pointer shrink-0 ${
                activeTabFilter === 'GATE_PASSES'
                  ? 'bg-slate-950 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              Gate Passes ({canteenGatePasses.length})
            </button>

            <button
              type="button"
              onClick={() => setActiveTabFilter('Z_READINGS')}
              className={`px-3 py-2 rounded-xl text-xs font-bold transition cursor-pointer shrink-0 ${
                activeTabFilter === 'Z_READINGS'
                  ? 'bg-slate-950 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              📊 Z-Readings Archive ({canteenZReadings.length})
            </button>

            <button
              type="button"
              onClick={() => setActiveTabFilter('FINANCIAL_REPORTS')}
              className={`px-3 py-2 rounded-xl text-xs font-bold transition cursor-pointer shrink-0 flex items-center gap-1.5 ${
                activeTabFilter === 'FINANCIAL_REPORTS'
                  ? 'bg-emerald-600 text-white shadow-sm ring-2 ring-emerald-300'
                  : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-300'
              }`}
              title="Official Payroll & Canteen Financial Reports (Cash Sale Matrix & Summary Deductions)"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>📊 Financial Reports</span>
            </button>
          </div>

          {/* Search Box - Only for POS records */}
          {activeTabFilter !== 'FINANCIAL_REPORTS' && (
            <div className="relative flex-1 sm:w-72">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search ref, customer, item, cashier..."
                className="w-full h-9 pl-9 pr-3 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-slate-400"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          )}

        </div>

        {/* Row 2: Comprehensive Date Range Filter Bar (Only for POS records) */}
        {activeTabFilter !== 'FINANCIAL_REPORTS' && (
          <>
            <div className="pt-3 border-t border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
              
              {/* Quick Presets */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mr-1 flex items-center gap-1">
                  <CalendarRange className="h-3.5 w-3.5 text-slate-500" />
                  <span>Claim Date:</span>
                </span>

                {[
                  { id: 'ALL', label: 'All Dates' },
                  { id: 'TODAY', label: 'Today' },
                  { id: 'YESTERDAY', label: 'Yesterday' },
                  { id: 'WEEK', label: 'Last 7 Days' },
                  { id: 'MONTH', label: 'This Month' }
                ].map(p => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleApplyPreset(p.id)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                      datePreset === p.id
                        ? 'bg-slate-900 text-white shadow-xs'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              {/* Custom Date Pickers: From & To */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1">
                  <span className="text-[10px] font-extrabold uppercase text-slate-500">From</span>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => handleCustomStartDateChange(e.target.value)}
                    className="bg-transparent text-xs font-semibold text-slate-800 focus:outline-none cursor-pointer"
                  />
                </div>

                <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1">
                  <span className="text-[10px] font-extrabold uppercase text-slate-500">To</span>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => handleCustomEndDateChange(e.target.value)}
                    className="bg-transparent text-xs font-semibold text-slate-800 focus:outline-none cursor-pointer"
                  />
                </div>

                {(startDate || endDate) && (
                  <button
                    type="button"
                    onClick={handleClearDateRange}
                    className="h-8 px-2.5 rounded-xl border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-100 text-xs font-bold flex items-center gap-1 transition cursor-pointer"
                    title="Reset Date Range Filter"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Reset</span>
                  </button>
                )}
              </div>

            </div>

            {/* Rule Explanation Banner */}
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-50/80 border border-amber-200 text-amber-900 text-[11px]">
              <Info className="h-3.5 w-3.5 text-amber-700 shrink-0" />
              <span>
                <strong>Date Range Rule:</strong> Transactions are identified and filtered by the <strong>Customer Claimed Date</strong>. When transactions are late-encoded, the date the customer claimed the goods is used rather than the actual system encoding timestamp.
              </span>
            </div>
          </>
        )}

      </div>

      {/* Main Ledger Table, Z-Readings Archive, or Financial Reports */}
      {activeTabFilter === 'FINANCIAL_REPORTS' ? (
        <CanteenFinancialReportsView
          canteenReceipts={canteenReceipts}
          canteenGatePasses={canteenGatePasses}
          cashLoans={cashLoans}
          cashAdvances={cashAdvances}
          personalPurchaseOrders={personalPurchaseOrders}
          staffList={staffList}
        />
      ) : activeTabFilter === 'Z_READINGS' ? (
        <div id="printable-report-table" className="bg-white border border-slate-200 rounded-3xl shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-100 bg-slate-50/60 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Calculator className="h-4 w-4 text-cyan-600" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                Cashier Shift Z-Readings Closeout Archive ({canteenZReadings.length} Reports)
              </h3>
            </div>
            <button
              type="button"
              onClick={() => {
                setSelectedZReadingDate(null);
                setShowZReadingModal(true);
              }}
              className="px-3 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-black transition cursor-pointer flex items-center gap-1.5 shadow-sm"
            >
              <Calculator className="h-3.5 w-3.5" />
              <span>Perform New Z-Reading</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3.5">Z-Counter No.</th>
                  <th className="px-4 py-3.5">Shift Date</th>
                  <th className="px-4 py-3.5">Shift Period</th>
                  <th className="px-4 py-3.5">Cashier</th>
                  <th className="px-4 py-3.5 text-right">Gross Sales (₱)</th>
                  <th className="px-4 py-3.5 text-right">Cash Collected (₱)</th>
                  <th className="px-4 py-3.5 text-right">Actual Counted (₱)</th>
                  <th className="px-4 py-3.5 text-center">Variance (Over/Short)</th>
                  <th className="px-4 py-3.5">Archived Time</th>
                  <th className="px-4 py-3.5 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {canteenZReadings.length === 0 ? (
                  <tr>
                    <td colSpan="10" className="px-4 py-12 text-center text-slate-400">
                      <Calculator className="h-8 w-8 mx-auto text-slate-300 mb-2" />
                      <p className="font-bold text-slate-600 text-sm">No archived Z-readings recorded yet</p>
                      <p className="text-xs text-slate-400 mt-1">
                        Click "Perform New Z-Reading" or "Shift Z-Reading" above to reconcile today's cash drawer and generate your official closeout report.
                      </p>
                    </td>
                  </tr>
                ) : (
                  canteenZReadings.map((z, idx) => (
                    <tr key={z.id || idx} className="hover:bg-slate-50 transition">
                      <td className="px-4 py-3 font-mono font-bold text-slate-900">{z.zCounter}</td>
                      <td className="px-4 py-3 font-bold text-slate-800">{z.date}</td>
                      <td className="px-4 py-3 text-slate-600">{z.shiftPeriod || 'Full Day'}</td>
                      <td className="px-4 py-3 font-medium text-slate-900">{z.cashierName}</td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-slate-900">
                        ₱{z.grossSales?.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-emerald-600">
                        ₱{z.cashSales?.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-slate-900">
                        ₱{z.actualCountedCash?.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                          (z.cashVariance || 0) === 0
                            ? 'bg-emerald-100 text-emerald-800'
                            : (z.cashVariance || 0) > 0
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}>
                          {(z.cashVariance || 0) === 0
                            ? 'Balanced'
                            : (z.cashVariance || 0) > 0
                            ? `+₱${z.cashVariance.toFixed(2)} Over`
                            : `-₱${Math.abs(z.cashVariance).toFixed(2)} Short`}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-400 font-mono text-[11px]">
                        {new Date(z.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </td>
                      <td className="px-4 py-3 text-center whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedZReadingDate(z.date);
                            setShowZReadingModal(true);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-cyan-50 hover:bg-cyan-100 text-cyan-800 border border-cyan-200 text-[11px] font-bold transition cursor-pointer flex items-center gap-1 mx-auto"
                          title="View & Reprint Thermal Z-Reading Slip"
                        >
                          <Receipt className="h-3 w-3" />
                          <span>View Z-Slip</span>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* Main Ledger Table */
        <div id="printable-report-table" className="bg-white border border-slate-200 rounded-3xl shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-100 bg-slate-50/60 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Receipt className="h-4 w-4 text-slate-600" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                Transaction Records Ledger ({filteredList.length} Entries)
              </h3>
            </div>
            <span className="text-[11px] text-slate-400 font-mono">
              Immutable Audit Trail · Grouped by Customer Claim Date
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-700">
            <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3.5">Date (Claimed / Effective)</th>
                <th className="px-4 py-3.5">Reference / No.</th>
                <th className="px-4 py-3.5">Record Type</th>
                <th className="px-4 py-3.5">Customer / Staff</th>
                <th className="px-4 py-3.5">Items &amp; Details</th>
                <th className="px-4 py-3.5">Payment Method</th>
                <th className="px-4 py-3.5 text-right">Amount (₱)</th>
                <th className="px-4 py-3.5">Cashier / Supervisor</th>
                <th className="px-4 py-3.5 text-center">Status</th>
                <th className="px-4 py-3.5 text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredList.length === 0 ? (
                <tr>
                  <td colSpan="10" className="px-4 py-12 text-center text-slate-400">
                    <FileText className="h-8 w-8 mx-auto text-slate-300 mb-2" />
                    <p className="font-bold text-slate-600 text-sm">No transaction records found</p>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {searchQuery || startDate || endDate ? 'Try adjusting your date range or clearing your search query.' : 'Transactions recorded in the Canteen POS register will appear here automatically.'}
                    </p>
                  </td>
                </tr>
              ) : (
                filteredList.map((item, idx) => {
                  const isVoid = item.category === 'VOID';
                  const isSalaryDed = item.paymentMethod === 'Salary Deduction';

                  return (
                    <tr key={`${item.id}-${idx}`} className={`transition ${isVoid ? 'bg-rose-50/30' : 'hover:bg-slate-50/80'}`}>
                      
                      {/* Date & Time (Claimed Date vs System Timestamp) */}
                      <td className="px-4 py-3 whitespace-nowrap text-slate-700">
                        <div className="font-bold text-slate-900 flex items-center gap-1.5 text-xs">
                          <Calendar className="h-3.5 w-3.5 text-slate-500" />
                          <span>{new Date(item.effectiveDate || item.timestamp).toLocaleDateString()}</span>
                        </div>
                        {item.isLateEncoded ? (
                          <div className="mt-1 space-y-0.5">
                            <span 
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-bold" 
                              title={item.lateReason ? `Late Reason: ${item.lateReason}` : 'Claimed earlier by customer'}
                            >
                              <Clock className="h-3 w-3 text-amber-700" />
                              Late Encoded (Claimed)
                            </span>
                            <div className="text-[10px] text-slate-400 font-mono">
                              Actual entry: {new Date(item.actualEncodedAt || item.timestamp).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
                            </div>
                            {item.lateReason && (
                              <div className="text-[10px] text-amber-800 italic truncate max-w-[180px]" title={item.lateReason}>
                                "{item.lateReason}"
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="text-[10px] text-slate-400 font-mono">
                            {new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </div>
                        )}
                      </td>

                      {/* Reference */}
                      <td className="px-4 py-3 font-mono font-bold text-slate-900 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span>{item.reference}</span>
                          {item.isITAdminAction && (
                            <span className="px-1.5 py-0.5 rounded bg-purple-100 text-purple-900 border border-purple-200 text-[9px] font-black uppercase tracking-wider" title="Transaction audited, balanced or touched by IT Admin">
                              IT Master
                            </span>
                          )}
                        </div>
                        {item.rawRecord?.unvoidedBy && (
                          <div className="text-[9px] text-blue-600 font-semibold mt-0.5">
                            ↺ Restored by IT ({item.rawRecord.unvoidedBy})
                          </div>
                        )}
                        {item.rawRecord?.voidedBy && item.status === 'VOIDED' && (
                          <div className="text-[9px] text-rose-600 font-medium mt-0.5">
                            Voided by: {item.rawRecord.voidedBy}
                          </div>
                        )}
                      </td>

                      {/* Record Type */}
                      <td className="px-4 py-3">
                        <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                          item.category === 'SALE'
                            ? (isSalaryDed ? 'bg-indigo-50 text-indigo-700 border border-indigo-200' : 'bg-emerald-50 text-emerald-700 border border-emerald-200')
                            : item.category === 'PO'
                            ? 'bg-blue-50 text-blue-700 border border-blue-200'
                            : item.category === 'VOID'
                            ? 'bg-rose-50 text-rose-700 border border-rose-200 font-black'
                            : item.category === 'DRAWER'
                            ? 'bg-purple-50 text-purple-800 border border-purple-200 font-bold'
                            : 'bg-amber-50 text-amber-700 border border-amber-200'
                        }`}>
                          {item.type}
                        </span>
                        {item.orderType && item.orderType !== 'Void Record' && (
                          <div className="text-[10px] text-slate-400 mt-0.5 font-medium">
                            {item.orderType}
                          </div>
                        )}
                      </td>

                      {/* Customer / Staff */}
                      <td className="px-4 py-3">
                        <div className="font-bold text-slate-900">{item.customerName}</div>
                        {item.staffId && (
                          <div className="text-[10px] text-slate-400 font-mono">ID: {item.staffId}</div>
                        )}
                      </td>

                      {/* Items Summary */}
                      <td className="px-4 py-3 max-w-xs">
                        <div className="text-slate-800 line-clamp-2" title={item.itemsSummary}>
                          {item.itemsSummary}
                        </div>
                        {item.itemsCount > 0 && item.category !== 'DRAWER' && (
                          <span className="text-[10px] text-slate-400 font-medium">
                            {item.itemsCount} total {item.itemsCount === 1 ? 'item' : 'items'}
                          </span>
                        )}
                        {item.reason && (
                          <div className="text-[10px] text-rose-600 font-medium italic mt-0.5">
                            Reason: {item.reason}
                          </div>
                        )}
                      </td>

                      {/* Payment Method */}
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="font-semibold text-slate-800 flex items-center gap-1.5">
                          {item.paymentMethod === 'Cash' ? (
                            <Banknote className="h-3.5 w-3.5 text-slate-500" />
                          ) : item.paymentMethod === 'Salary Deduction' ? (
                            <CreditCard className="h-3.5 w-3.5 text-indigo-600" />
                          ) : item.category === 'DRAWER' ? (
                            <Banknote className="h-3.5 w-3.5 text-purple-600" />
                          ) : null}
                          <span>{item.paymentMethod}</span>
                        </div>
                        {isSalaryDed && (
                          <div className="text-[9px] text-emerald-600 font-bold">
                            Auto-Paid via Coop
                          </div>
                        )}
                        {item.category === 'DRAWER' && (
                          <div className="text-[9px] text-purple-600 font-semibold">
                            Drawer Ledger
                          </div>
                        )}
                      </td>

                      {/* Total Amount */}
                      <td className={`px-4 py-3 text-right font-mono font-bold whitespace-nowrap ${
                        isVoid || (item.category === 'DRAWER' && (item.rawRecord?.type === 'VOID_REFUND' || item.amount < 0))
                          ? 'text-rose-600'
                          : item.category === 'DRAWER'
                          ? 'text-emerald-700'
                          : 'text-slate-900 text-sm'
                      }`}>
                        {isVoid || (item.category === 'DRAWER' && (item.rawRecord?.type === 'VOID_REFUND' || item.amount < 0)) ? '-' : (item.category === 'DRAWER' && item.amount > 0 ? '+' : '')}₱{Math.abs(item.amount).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                      </td>

                      {/* Cashier / Supervisor */}
                      <td className="px-4 py-3 whitespace-nowrap text-slate-600 font-medium">
                        <div className="flex items-center gap-1">
                          <span>{item.cashier}</span>
                          {(item.cashier?.toLowerCase().includes('it') || item.isITAdminAction) && (
                            <ShieldAlert className="h-3 w-3 text-purple-500 shrink-0" title="IT Admin Verified Record" />
                          )}
                        </div>
                      </td>

                      {/* Status */}
                      <td className="px-4 py-3 text-center whitespace-nowrap">
                        <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                          item.status === 'COMPLETED' || item.status === 'Fulfilled' || item.status === 'Cleared'
                            ? 'bg-slate-900 text-white'
                            : item.status === 'VOIDED'
                            ? 'bg-rose-100 text-rose-800'
                            : item.category === 'DRAWER'
                            ? 'bg-purple-100 text-purple-900 font-bold'
                            : 'bg-slate-100 text-slate-700'
                        }`}>
                          {item.status}
                        </span>
                      </td>

                      {/* Action */}
                      <td className="px-4 py-3 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1.5">
                          {item.category === 'SALE' && onShowReceipt && (
                            <button
                              type="button"
                              onClick={() => onShowReceipt(item.rawRecord)}
                              className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold transition cursor-pointer flex items-center gap-1"
                              title="View / Print Receipt"
                            >
                              <Eye className="h-3 w-3" />
                              <span>Receipt</span>
                            </button>
                          )}
                          {item.category === 'SALE' && item.status !== 'VOIDED' && (isITAdmin || isSuperAdmin || currentUser?.role === 'canteen_head' || currentUser?.name === 'Glen Nobleza') && (
                            <button
                              type="button"
                              onClick={() => {
                                setReportVoidItem(item.rawRecord);
                                setReportVoidReason('');
                                setReportRestoreStock(true);
                                setReportAdjustDrawer(item.paymentMethod === 'Cash');
                              }}
                              className="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold transition cursor-pointer flex items-center gap-1"
                              title="Void Transaction (Stock & Drawer Reconciliation)"
                            >
                              <Ban className="h-3 w-3" />
                              <span>Void</span>
                            </button>
                          )}
                          {item.category === 'GATE_PASS' && onShowGatePass && (
                            <button
                              type="button"
                              onClick={() => onShowGatePass(item.rawRecord)}
                              className="px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-[11px] font-bold transition cursor-pointer flex items-center gap-1"
                              title="View Gate Pass"
                            >
                              <Eye className="h-3 w-3" />
                              <span>Gate Pass</span>
                            </button>
                          )}
                        </div>
                      </td>

                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

      </div>
      )}

      {/* Daily Shift Closeout & Cashier Z-Reading Modal */}
      {showZReadingModal && (
        <CanteenZReadingModal
          defaultDate={selectedZReadingDate}
          onClose={() => {
            setShowZReadingModal(false);
            setSelectedZReadingDate(null);
          }}
        />
      )}

      {/* Canteen Reports Void Transaction Modal */}
      {reportVoidItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-md w-full overflow-hidden">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-rose-950 text-white">
              <div className="flex items-center gap-2.5">
                <Ban className="h-5 w-5 text-rose-400" />
                <div>
                  <h3 className="text-sm font-black">Void Transaction</h3>
                  <p className="text-[10px] text-rose-300">Automatic inventory return & cash drawer refund</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setReportVoidItem(null)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono font-bold text-slate-900">{reportVoidItem.receiptNo}</span>
                  <span className="text-xs font-mono font-black text-rose-700">₱{Number(reportVoidItem.total || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                </div>
                <div className="text-xs text-slate-600 font-semibold">{reportVoidItem.customerName} · {reportVoidItem.paymentMethod}</div>
                <div className="text-[11px] text-slate-400">
                  {reportVoidItem.items?.map(i => `${i.quantity}x ${i.name}`).join(', ') || 'No line items'}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Reason for Void <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={2}
                  required
                  placeholder="e.g. Customer cancelled order / Cashier wrong encoding"
                  value={reportVoidReason}
                  onChange={(e) => setReportVoidReason(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>

              <div className="space-y-2 pt-1">
                <label className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={reportRestoreStock}
                    onChange={(e) => setReportRestoreStock(e.target.checked)}
                    className="w-4 h-4 rounded text-cyan-600 cursor-pointer"
                  />
                  <div className="text-xs">
                    <span className="font-bold text-slate-800 block">Restore Inventory Stock</span>
                    <span className="text-[10px] text-slate-500">Automatically returns line-item quantities back to Canteen Supplies</span>
                  </div>
                </label>

                {reportVoidItem.paymentMethod === 'Cash' && (
                  <label className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={reportAdjustDrawer}
                      onChange={(e) => setReportAdjustDrawer(e.target.checked)}
                      className="w-4 h-4 rounded text-rose-600 cursor-pointer"
                    />
                    <div className="text-xs">
                      <span className="font-bold text-slate-800 block">Deduct Refund from Register Cash Drawer</span>
                      <span className="text-[10px] text-slate-500">Records a ₱{Number(reportVoidItem.total || 0).toLocaleString()} cash refund outflow in drawer ledger</span>
                    </div>
                  </label>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setReportVoidItem(null)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!reportVoidReason.trim()}
                  onClick={() => {
                    adminVoidCanteenReceipt(reportVoidItem.receiptNo, {
                      reason: reportVoidReason.trim(),
                      restoreStock: reportRestoreStock,
                      adjustCashDrawer: reportAdjustDrawer,
                      voidedBy: currentUser?.name || 'Canteen Head'
                    });
                    setReportVoidItem(null);
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-black bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white transition flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <Ban className="h-4 w-4" />
                  <span>Confirm Void</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Reset Transaction Report Modal */}
      {showResetReportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="bg-slate-900 px-6 py-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-2xl bg-rose-500/20 border border-rose-500/40 flex items-center justify-center">
                  <AlertTriangle className="h-5 w-5 text-rose-400" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-white">Reset Transaction Report</h3>
                  <p className="text-[11px] text-slate-400">
                    Current records: {canteenReceipts.length} receipts · {(canteenDrawer?.transactions || []).length} drawer logs · {canteenVoidLogs.length} voids
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isResettingReport}
                onClick={() => setShowResetReportModal(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1.5">
                <div className="font-extrabold flex items-center gap-1.5">
                  <Info className="h-4 w-4 text-amber-600 shrink-0" />
                  <span>Inventory Stocks &amp; Sales Invoices will NOT be affected.</span>
                </div>
                <p className="text-[11px] text-amber-800 leading-relaxed">
                  Recommended: download a CSV backup first before clearing transaction history.
                </p>
                <button
                  type="button"
                  onClick={handleExportCSV}
                  className="mt-1 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-amber-100 border border-amber-300 text-[11px] font-bold text-amber-900 transition cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Export CSV Backup First</span>
                </button>
              </div>

              <div className="space-y-2.5">
                {/* Option 1: Reset All Transaction Report Data */}
                <button
                  type="button"
                  disabled={isResettingReport}
                  onClick={async () => {
                    if (
                      window.confirm(
                        'RESET TRANSACTION REPORT?\n\nThis will permanently clear ALL POS Receipts, Salary Deductions Ledger, Staff Canteen Balances, Cash Drawer Logs (balance -> ₱0.00), Void Logs, Gate Passes, Personal POs, and Z-Readings.\n\nInventory Stocks and Sales Invoices will remain untouched.\n\nContinue?'
                      )
                    ) {
                      setIsResettingReport(true);
                      const res = await resetCanteenTransactions({
                        includeReceipts: true,
                        includeDeductions: true,
                        includeDrawer: true,
                        includeVoids: true,
                        includeGatePasses: true,
                        includePOs: true,
                        includeZReadings: true
                      });
                      setIsResettingReport(false);
                      if (res?.success) {
                        setShowResetReportModal(false);
                      }
                    }
                  }}
                  className="w-full text-left p-4 rounded-2xl border-2 border-rose-200 bg-rose-50/70 hover:bg-rose-100/80 disabled:opacity-50 transition cursor-pointer space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-rose-900 flex items-center gap-1.5">
                      <Trash2 className="h-4 w-4 text-rose-600" />
                      <span>Clear ALL Transaction Report Records</span>
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-rose-200 text-rose-900 text-[10px] font-black uppercase">
                      Full Reset
                    </span>
                  </div>
                  <p className="text-[11px] text-rose-800 leading-relaxed">
                    Resets Total Sales, Cash Tendered, Salary Deductions, Drawer Cash Fund (₱0.00), Voids, Gate Passes, and Z-Readings back to 0 so you can start a fresh cycle.
                  </p>
                </button>

                {/* Option 2: Reset Cash Drawer & Voids Only */}
                <button
                  type="button"
                  disabled={isResettingReport}
                  onClick={async () => {
                    if (
                      window.confirm(
                        'Reset ONLY Cash Drawer Logs (balance -> ₱0.00) and Void Logs?\n\nPOS Sales Receipts and Salary Deductions will stay intact.'
                      )
                    ) {
                      setIsResettingReport(true);
                      const res = await resetCanteenTransactions({
                        includeReceipts: false,
                        includeDeductions: false,
                        includeDrawer: true,
                        includeVoids: true,
                        includeGatePasses: false,
                        includePOs: false,
                        includeZReadings: false
                      });
                      setIsResettingReport(false);
                      if (res?.success) {
                        setShowResetReportModal(false);
                      }
                    }
                  }}
                  className="w-full text-left p-4 rounded-2xl border border-slate-200 bg-slate-50 hover:bg-slate-100 disabled:opacity-50 transition cursor-pointer space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                      <RotateCcw className="h-4 w-4 text-slate-700" />
                      <span>Reset Cash Drawer &amp; Void Logs Only</span>
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-slate-200 text-slate-800 text-[10px] font-bold uppercase">
                      Keep Sales
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    Clears Cash Drawer Fund logs (resets to ₱0.00) and Void audit logs while preserving all POS Sales Receipts and Salary Deductions.
                  </p>
                </button>
              </div>

              <div className="flex items-center justify-end pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={isResettingReport}
                  onClick={() => setShowResetReportModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                >
                  {isResettingReport ? 'Resetting...' : 'Cancel'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

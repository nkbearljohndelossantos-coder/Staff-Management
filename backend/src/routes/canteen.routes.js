import { Router } from 'express';
import {
  getInventory,
  createInventoryItem,
  updateInventoryItem,
  resetInventoryStock,
  getReceipts,
  createReceipt,
  getDeductionsLedger,
  getStaffBalances,
  getActiveDrawerSession,
  openDrawerSession,
  closeDrawerSession,
  getDrawerTransactions,
  recordDrawerTransaction,
  getGatePasses,
  createGatePass,
  getVoidLogs,
  getSalesInvoices,
  createSalesInvoice,
  deleteSalesInvoice,
  resetSalesInvoices,
  resetCanteenTransactions,
  getMfgProducts,
  createMfgProduct
} from '../controllers/canteenController.js';
import { authenticateToken, requireRole } from '../middleware/auth.js';

const router = Router();

// Prevent browser, Service Worker, or proxy caching of live canteen data
router.use((req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  next();
});

// Public catalog and live stock reading for POS Terminals & Kiosks
router.get('/inventory', getInventory);
// Direct terminal stock & inbound invoice management (accessible for POS terminals & Canteen Hub)
router.post('/inventory/reset-stock', resetInventoryStock);
router.put('/inventory/:id', updateInventoryItem);
router.get('/invoices', getSalesInvoices);
router.post('/invoices', createSalesInvoice);
router.post('/invoices/reset', resetSalesInvoices);
router.delete('/invoices/:id', deleteSalesInvoice);

router.use(authenticateToken);

const CANTEEN_ROLES = ['admin', 'canteen', 'canteen_manager', 'canteen_admin', 'superadmin', 'hr', 'it_admin'];

// Inventory mutations
router.post('/inventory', requireRole(...CANTEEN_ROLES), createInventoryItem);

// POS & Receipts
router.get('/receipts', getReceipts);
router.post('/receipts', createReceipt);
router.post('/transactions/reset', requireRole(...CANTEEN_ROLES), resetCanteenTransactions);

// Deductions & Balances
router.get('/deductions', getDeductionsLedger);
router.get('/balances', getStaffBalances);

// Cash Drawer
router.get('/drawer/active', getActiveDrawerSession);
router.post('/drawer/open', openDrawerSession);
router.post('/drawer/:id/close', closeDrawerSession);
router.get('/drawer/transactions', getDrawerTransactions);
router.post('/drawer/transactions', recordDrawerTransaction);

// Manufacturing Products
router.get('/mfg/products', getMfgProducts);
router.post('/mfg/products', requireRole('admin', 'superadmin'), createMfgProduct);

// Logistics & Audit
router.get('/gate-passes', getGatePasses);
router.post('/gate-passes', createGatePass);
router.get('/void-logs', getVoidLogs);

export default router;

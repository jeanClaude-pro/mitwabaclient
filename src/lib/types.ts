export type Role = 'SUPERADMIN' | 'STOCK_MANAGER' | 'VIEWER'
export const ROLES: Role[] = ['SUPERADMIN', 'STOCK_MANAGER', 'VIEWER']
export const BASE_UNITS = ['PIECE', 'BOTTLE', 'BAG', 'PAIR', 'ROLL', 'GRAM', 'KILOGRAM', 'MILLILITER', 'LITER', 'CENTIMETER', 'METER'] as const
export type BaseUnit = (typeof BASE_UNITS)[number]
export const PACKAGE_TYPES = ['CARTON', 'BOX', 'PACK', 'CRATE', 'SACK', 'DOZEN', 'PALLET'] as const
export type PackageType = (typeof PACKAGE_TYPES)[number]
export const DIRECT_OPERATIONS = ['SALE', 'PURCHASE_RECEIPT', 'CUSTOMER_RETURN', 'SUPPLIER_RETURN', 'DAMAGE', 'LOSS', 'THEFT', 'INTERNAL_CONSUMPTION'] as const
export type DirectOperation = (typeof DIRECT_OPERATIONS)[number]
export const MOVEMENT_TYPES = ['INITIAL_STOCK', ...DIRECT_OPERATIONS, 'ADJUSTMENT_IN', 'ADJUSTMENT_OUT', 'STOCKTAKING_CORRECTION', 'REVERSAL'] as const
export type MovementType = (typeof MOVEMENT_TYPES)[number]
/** For the on-screen preview only; the server decides the real direction. */
export const INCOMING: readonly MovementType[] = ['INITIAL_STOCK', 'PURCHASE_RECEIPT', 'CUSTOMER_RETURN', 'ADJUSTMENT_IN']
export const REASON_REQUIRED: readonly MovementType[] = ['DAMAGE', 'LOSS', 'THEFT', 'INTERNAL_CONSUMPTION']
export type StockStatus = 'IN' | 'LOW' | 'OUT'
export type Currency = 'CDF' | 'USD'

export interface User { id: string; name: string; email: string; role: Role; mustChangePassword: boolean }
/** A sign-up waiting for approval has no role yet. */
export interface UserRow extends Omit<User, 'role'> { role: Role | null; active: boolean; pending: boolean; lastLoginAt: string | null; createdAt: string }
export interface Ref { id: string; name: string }
export interface Product {
  id: string; sku: string; barcode: string | null; name: string; description: string; category: Ref | null; supplier: Ref | null; imageKey: string | null; baseUnit: BaseUnit; packageType: PackageType | null; unitsPerPackage: number;
  minStock: number; currentStock: number; stockVersion: number; stockStatus: StockStatus; initialStock: number; lastMovementAt: string | null; status: 'ACTIVE' | 'ARCHIVED'; createdAt: string; updatedAt: string;
  currency: Currency | null; priceMinor: number | null; packagePriceMinor: number | null; costMinor: number | null; packageCostMinor: number | null; stockValueMinor: number | null; averageCostMinor: number | null
}
/** All a stock manager receives about a product: enough to name it, never how much there is. */
export type ProductOption = Pick<Product, 'id' | 'sku' | 'barcode' | 'name' | 'imageKey' | 'baseUnit' | 'packageType' | 'unitsPerPackage'>
export type PickedProduct = ProductOption & Partial<Product>
export interface Category { _id: string; name: string; description: string; active: boolean }
export interface Supplier { _id: string; name: string; phone: string; email: string; address: string; active: boolean }
export interface PageMeta { page: number; limit: number; total: number; pages: number }
export interface Entered { packages: number; pieces: number; packageType: PackageType | null; unitsPerPackage: number }
export interface Movement { _id: string; operation: string; reference: string; product: string; productName: string; sku: string; type: MovementType; effectiveType: MovementType; quantity: number; stockBefore: number; stockAfter: number; baseUnit: BaseUnit; entered: Entered; reason: string; externalReference: string; userName: string; createdAt: string; reversed: boolean }
export interface OperationLineResult { movementId: string; productId: string; productName: string; quantity: number; stockBefore: number; stockAfter: number; stockStatus: StockStatus; baseUnit: BaseUnit; packageType: PackageType | null; unitsPerPackage: number }
export interface OperationResult { operationId: string; reference: string; type: MovementType; createdAt: string; lines: OperationLineResult[] }
export interface OperationLine { productId: string; packages: number; pieces: number; unitAmountMinor?: number | null; packageAmountMinor?: number | null }
export interface OperationBody { type: DirectOperation; reason?: string; externalReference?: string; lines: OperationLine[] }
export type SubmissionStatus = 'PENDING' | 'APPROVED' | 'REJECTED'
export interface SubmissionReceipt { id: string; reference: string; type: MovementType; status: SubmissionStatus; createdAt: string }
/** `currentStock` is sent to superadmins only, while the operation waits. */
export interface SubmissionLine { product: string; productName: string; sku: string; baseUnit: BaseUnit; quantity: number; entered: Entered; currentStock?: number | null }
export interface Submission { _id: string; reference: string; type: MovementType; lines: SubmissionLine[]; reason: string; externalReference: string; status: SubmissionStatus; submittedByName: string; decidedByName: string; decidedAt: string | null; decisionNote: string; resultReference: string; createdAt: string }
export interface Correction { _id: string; kind: 'ADJUSTMENT' | 'REVERSAL'; product: { _id: string; currentStock: number; baseUnit: BaseUnit; packageType: PackageType | null; unitsPerPackage: number } | null; productName: string; quantity: number; operationReference: string; reason: string; status: 'PENDING' | 'APPROVED' | 'REJECTED'; requestedByName: string; decidedByName: string; decidedAt: string | null; decisionNote: string; createdAt: string }
export interface Settings { businessName: string; logoKey: string | null; address: string; phone: string; email: string; defaultLanguage: 'fr' | 'en'; timezone: string; defaultUnit: BaseUnit; defaultMinStock: number; signupEnabled: boolean; financeEnabled: boolean; currencies: Currency[]; reportFooter: string; notifications: { lowStock: boolean; outOfStock: boolean; push: boolean; retentionDays: number }; pushPublicKey: string | null }
export type StocktakingStatus = 'DRAFT' | 'IN_PROGRESS' | 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED' | 'CANCELLED'
export interface Stocktaking { _id: string; reference: string; title: string; status: StocktakingStatus; scope: 'ALL' | 'CATEGORY'; categoryName: string; itemCount: number; createdByName: string; decidedByName: string; decisionNote: string; createdAt: string }
export interface StocktakingDetails extends Stocktaking { figures: { counted: number; uncounted: number; exact: number; positive: number; negative: number; accuracy: number | null }; moved: { product: string; productName: string; difference: number; currentStock: number }[] }
export interface StocktakingItem { _id: string; product: string; productName: string; sku: string; barcode?: string; baseUnit: BaseUnit; packageType: PackageType | null; unitsPerPackage: number; expected: number | null; counted: number | null; difference: number | null; entered: Entered | null; note: string; countedByName: string; liveVersion: number }
export type AlertType = 'LOW_STOCK' | 'OUT_OF_STOCK' | 'SUBMISSION_PENDING' | 'CORRECTION_PENDING' | 'STOCKTAKING_PENDING' | 'INTEGRITY' | 'USER_PENDING'
export interface Alert { _id: string; type: AlertType; status: 'ACTIVE' | 'RESOLVED'; severity: 'info' | 'warning' | 'critical'; product: string | null; resourceId: string | null; data: { productName?: string; stock?: number; minStock?: number; baseUnit?: BaseUnit; label?: string; requestedBy?: string; mismatches?: number; chainBreaks?: number }; lastTriggeredAt: string; read: boolean }
export interface AuditRow { _id: string; userName: string; action: string; resource: string; resourceId: string | null; before: unknown; after: unknown; outcome: 'SUCCESS' | 'FAILURE'; requestId: string; createdAt: string }
export type UnitTotals = { baseUnit: BaseUnit } & Record<'incoming' | 'outgoing' | 'net' | 'sold' | 'received' | 'damaged' | 'lost' | 'stolen' | 'consumed' | 'corrections' | 'customerReturned' | 'supplierReturned', number>
export interface Dashboard {
  current: {
    asOf: string; counts: { registered: number; active: number; IN: number; LOW: number; OUT: number }; stockByUnit: { baseUnit: BaseUnit; stock: number; products: number }[]; byCategory: { id: string; name: string; baseUnit: BaseUnit; stock: number; products: number; low: number; out: number }[];
    valuation?: { currency: Currency | null; acquisitionValue: number; potentialSalesValue: number; withoutCost: number; withoutPrice: number }[]
    attention: { _id: string; name: string; currentStock: number; minStock: number; stockStatus: StockStatus; baseUnit: BaseUnit }[]; recent: Movement[]
  }
  today: { date: string; totals: UnitTotals[] }
  period: { from: string; to: string; days: number; bucket: 'day' | 'week' | 'month'; buckets: string[]; previousFrom: string; previousTo: string; totals: UnitTotals[]; previous: UnitTotals[]; trend: { bucket: string; baseUnit: BaseUnit; incoming: number; outgoing: number; sold: number; losses: number }[]; topProducts: { id: string; name: string; baseUnit: BaseUnit; sold: number }[]; finance: { currency: Currency; salesValue: number; costOfGoodsSold: number; grossProfit: number; incompleteSales: number; lossValue: number }[] }
}
export const REPORT_IDS = ['inventory', 'movements', 'sales', 'receipts', 'customer-returns', 'supplier-returns', 'losses', 'low-stock', 'out-of-stock', 'performance', 'valuation', 'stocktaking', 'user-activity'] as const
export type ReportId = (typeof REPORT_IDS)[number]
export type ColumnType = 'text' | 'qty' | 'int' | 'decimal' | 'money' | 'datetime' | 'movement' | 'unit' | 'status' | 'packages' | 'percent'
export type ReportRow = Record<string, unknown>
export interface Report { id: ReportId; scope: 'period' | 'snapshot' | 'none'; columns: { key: string; type: ColumnType; sortable: boolean; sum: boolean }[]; rows: ReportRow[]; totals: { byUnit: ReportRow[]; byCurrency: ReportRow[] }; period: { from: string; to: string }; info: { subtitle: string; figures: { key: string; type: ColumnType; value: number | null; baseUnit?: BaseUnit }[] } | null; pagination: PageMeta }
export interface StockSheet { product: Product; period: { from: string; to: string; days: number }; figures: Record<'opening' | 'closing' | 'incoming' | 'outgoing' | 'received' | 'sold' | 'corrections' | 'discrepancies' | 'movements', number>; rows: { _id: string; date: string; reference: string; type: MovementType; effectiveType: MovementType; description: string; incoming: number; outgoing: number; balance: number; user: string }[]; pagination: PageMeta }
export interface ImportBatch { id: string; fileName: string; status: 'PREVIEW' | 'PROCESSING' | 'DONE'; stalled: boolean; total: number; valid: number; invalid: number; imported: number; failed: number; rows: { row: number; data: Record<string, unknown>; errors: { field: string; code: string }[]; status: 'VALID' | 'INVALID' | 'IMPORTED' | 'FAILED'; error: string | null }[] }
export interface IntegrityReport { _id: string; checkedProducts: number; checkedMovements: number; healthy: boolean; trigger: string; createdAt: string; balanceMismatches: { product: string; name: string; sku: string; stored: number; ledger: number; difference: number }[]; chainBreaks: { product: string; seq: number }[] }

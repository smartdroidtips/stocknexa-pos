## StockNexa POS v0.8.5

Customer Sale History update: live customer search, click a customer to hide the customer list and display invoice history, and an Invoices checkbox to show/hide invoice rows.

# StockNexa POS v0.7.9

Local-network POS for STOCKNEXA. It includes product, purchase and sale workflows, plus multi-currency purchase freight and sale payment controls.

## Sale invoice

- Invoice-level discount.
- Customer selection is required for every sale, including a selectable **Walk-in Customer**.
- Customer search uses the same live AJAX search style as product search.
- Sale Date is not shown or entered manually; the POS records the system's current date.
- Product search results now show product name, stock and sale rate in a clear two-line menu.
- Product search supports **Up/Down Arrow** selection; **Enter** selects the highlighted product and moves to Quantity. Enter then moves through Quantity, Sale Rate and Add Product; after Add Product, focus returns to Product Search.
- The save actions are now **Cash Sale** and **Credit Sale**. Cash Sale completes the payment; Credit Sale requires a remaining balance.
- A partially made new sale invoice is auto-saved in the browser and restored after an accidental navigation or refresh.
- Walk-in Customer can only be saved as a fully paid Cash Sale; Walk-in credit and bank payments are blocked at the screen and server level.
- Separate Cash Received and Bank Received amounts remain available for selected registered customers.
- Required bank-account selection for bank payments.
- The Sale Invoice toolbar has no Settings button; use the clearly visible **Banks** sidebar menu directly below **Sale**.
- Held invoices can be saved, resumed or deleted without changing stock.
- Recent invoices, invoice search and Sale Return are available from the sale toolbar.
- Saving a sale reduces stock; saving a sale return restores the returned quantity.
- Recent Invoices now includes browser **Preview** and Excel-compatible invoice export.
- Admin users can load and edit an unreturned sale invoice; the POS restores and reapplies stock inside one safe transaction.
- New sale invoice numbers are plain sequential digits: `1`, `2`, `3` — without a word prefix or zero padding.
- Admin can delete an unreturned invoice; the deleted sale’s stock is restored automatically. Returned invoices remain protected.
- Sale AJAX search menus now stay above the form and table without overlapping their controls.
- **Quotation** now opens a dedicated quotation mode with only a Save Quotation button. It does not change stock.
- **Quotation History** hides the quotation-making form while history is open. From history, you can view, edit, delete or use **Move to Invoice**; then select Cash Sale or Credit Sale to convert it into a sale.

## Purchase invoice

- Purchase Invoice is now compact; supplier, date, currency, exchange and freight controls can be shown or hidden with one button.
- A supplier is required and selected with live AJAX search.
- Product live-search results no longer overlap the product entry controls.
- Product search supports **Up/Down Arrow** selection and Enter navigation through Qty., Purchase Rate, Sale Rate and Add Product. After adding a line, focus returns to Product Search.
- Set **Profit Average (%)** at the top; each purchase rate suggests a sale rate rounded to the nearest 100 (for example, 1495 becomes 1500).
- **Save Unmoved Purchase** keeps the invoice out of stock, while **Save Purchase & Move Stock** saves and updates stock in one transaction.

## Banks

- **Banks → Add Banks** records bank details and opening balance.
- **Supplier Paid** supports both Cash and Bank payments with a required bank selection for bank payments. Bank payments reduce the selected bank balance.
- **Banks → Bank Balance** shows opening balance, bank sale receipts, bank expenses, supplier bank payments, shop assets, owner drawings, transfers in/out and live balance.
- **Banks → Bank Balance Transfer** moves only available balance between two selected bank accounts.

## Accounts and cash control

- The sidebar is a click-only accordion: opening one menu closes the previously open menu. Opening **Sale**, Dashboard or Settings closes all expanded menus.
- **Accounts → Shop Assets** records long-term shop items such as counters, laptops or display racks. **Accounts → Owner Drawings** records money taken by the owner. Each entry can be Cash or Bank and immediately affects the related balance.
- **Cash In Hand** now shows Cash Sale / Collection Received and its closing **Cash in Locker** balance as of the selected To Date, including cash expenses, supplier cash payments, assets and owner drawings.
- **Profit & Loss** shows outstanding supplier credit purchases separately. Shop assets and owner drawings are also visible separately and are not deducted twice from net profit.

## Remaining business modules

- **Expense Categories** and **Expenses** are now working. Expenses can be paid by cash or a selected bank account, and saved expenses can be edited or deleted.
- **Purchase Return** lets you search a moved purchase, return available product quantities and reduce stock safely. Purchase Return History and Product Purchase History are available in the Purchase menu.
- **Stock** menu now includes available stock, all stock, low stock (including zero-stock products), price list print/Excel export, editable expiry dates and Stock Adjustment with a permanent value-effect history.
- **Customers** menu now includes sale history, register, AJAX customer/product-filtered sale products, AJAX customer-filtered credit sales and Collections. Collections support a settlement discount that clears the remaining balance to zero.
- Every remaining **Reports** page is active: sale/user/shift/category/product reports, payments, discounts, returns, sale-slip preview, corrected cash state/cash-in-hand and Profit & Loss. Stock adjustment gain/loss is included in Profit & Loss.
- **Users**, **User Permissions** and **Settings** are active. Settings controls low-stock level, default profit percentage, sale-rate rounding and opening cash.
- The main dashboard now displays live totals, recent invoices and top sale products for the selected date range.

## Start on the main computer

1. Install Node.js 24 or newer once.
2. Double-click `Install-POS-First-Time.bat` for the first setup.
3. After that, double-click `Start-StockNexa-POS.bat` whenever you want to run POS.

The browser opens automatically. Keep the black server window open while the POS is in use.

For another computer on the same Wi-Fi/LAN, open `http://MAIN-PC-IP:3000` in a browser. Allow Node.js through Windows Firewall on **Private networks** when Windows asks.

## First login

- Username: `admin`
- Password: `admin123`

Change the default password before using the POS with real shop data.

## Data

The local `pos.db` database is created automatically in the project folder. Keep a backup copy of this file before Windows reinstall or hardware changes.


## v0.7.5 — Bank account management

- Bank account details can now be edited from Add Banks.
- Bank accounts can be deactivated and reactivated without deleting historical transactions.
- Inactive accounts are excluded from new sale payments, supplier payments, customer collections, expenses, assets, owner drawings, and bank transfer selectors.
- Existing databases are upgraded automatically with an `is_active` column; existing bank accounts remain active by default.


## v0.7.5 updates
- Customer and supplier records support edit and activate/deactivate actions.
- Products support edit and activate/deactivate actions. Inactive products/customers/suppliers are excluded from new transaction selectors.
- Supplier list shows outstanding balance (purchases minus supplier payments).
- Supplier purchase history can be opened by clicking a supplier in the list or from the Supplier Purchase History menu with live search.
- Existing databases are migrated automatically to add status columns; existing records remain active.


## v0.7.6 — Reports and navigation improvements

- Clicking a supplier name in Suppliers List opens the dedicated Supplier Purchase History page and loads that supplier's history.
- Product Purchase History includes an Open Invoice action to open the corresponding purchase invoice screen.
- Purchase Return History supports changing the return date and deleting a return; deletion restores returned quantities to stock.
- Price List now excludes zero-quantity products and groups products under full-width category rows.
- All Stock includes quantity filters (>0, <0, =0, All); Products Low Stock supports below-15, 0–10 and 0–5 ranges.
- Report tables support click-to-sort, Excel-compatible CSV export, and print/save-as-PDF.
- Added Balance Sheet, Product Wise Profit, Customer Wise Profit, Product Aging and Stock Adjustment Report menus.
- Dashboard quick actions added for Sale, Quotation, Ledgers, Outstanding, Sale History by Invoice and Stock.

Accounting reports now use a reconstructed FIFO cost flow for new ledger rebuilds. FIFO depends on complete dated purchase, sale, return and adjustment history; inferred opening stock uses current quantity less recorded movements and falls back to saved purchase price where history cannot provide a cost. Review Accounting Audit and physically verify inventory before relying on results. Replacement workflow remains a quantity exchange; price differences/refunds need separate accounting review.


## v0.7.7 upgrade notes

- Supplier Purchase History search field, results table and balance panel have responsive CSS and consistent focus states.
- Customer Sale History customer names open that customer's invoice list; invoice numbers open the saved invoice preview.
- Sale History invoice numbers open the invoice preview directly.
- Purchase Return History now opens a separately printable return invoice and allows editing the return date and quantities for each existing return line. Stock is restored/re-applied transactionally and return totals are recalculated.
- Added Accounts → Capital to record owner capital contributions by cash or bank.
- Added Stock → Replacement workflow with AJAX search for original invoice and products, validation against sold quantity and replacement stock, stock updates, and a replacement report. This is a quantity exchange workflow; it does not automatically post price differences or a full double-entry journal.
- Balance Sheet now includes capital contributions and customer collections in estimated cash/bank totals, and exposes an unreconciled difference. It is a reconciliation aid, not a fully double-entry accounting ledger; verify opening balances, historical payments, inventory valuation and retained earnings before using it for statutory accounts.
- New `capital_contributions` and `replacements` tables are created automatically at startup. Existing POS database records are not replaced by this ZIP. Back up `pos.db` before upgrading.

## Validation

- `node --check server.js` passed.
- `node --check public/app.js` passed.
- `node --check public/remaining-modules-v6.js` passed.
- SQLite schema creation smoke test passed.
- Full live UI/API integration testing was not run in this environment because the Express dependency was not installed here. Run `npm install` on the POS computer before starting the application if dependencies are not already installed.

## Accounting v0.7.8 — opening balances, general ledger and inventory valuation

- Added a double-entry general ledger with generated journals for sales, sales receipts, purchases, purchase returns, supplier payments, expenses, capital contributions, drawings, shop assets, sale returns, stock adjustments and cost-of-goods-sold entries.
- Added `Accounts → Accounting Setup / Opening Balances`. Set one opening cut-off date and enter debit/credit balances for cash, bank, receivables, inventory, fixed assets, payables, capital, retained earnings and drawings. Existing legacy cash/bank opening balances are migrated once if no accounting opening balances exist.
- Transactions on or before the selected cut-off date are treated as prior-period activity and are not generated again from operational records. Reconcile the opening balances against bank statements, customer/supplier ledgers and stock count first.
- Added `Accounts → General Ledger` with journal references and CSV export.
- Added `Accounts → Inventory Valuation` to record a physical count, valuation date and unit cost for each product. A product is marked verified only when its counted quantity matches the current POS quantity. The inventory control account is reconciled to the resulting current inventory valuation through a stock gain/loss adjustment.
- Balance Sheet now reads the double-entry ledger and current inventory valuation. Journal entries are rebuilt idempotently from source records on report access; original POS transactions are not changed by this rebuild.

### Accounting control notes

The notes above describe the v0.7.8 starting point and are superseded by the v0.7.9 controls below. This remains a shop-management accounting implementation and is not a substitute for an accountant's statutory sign-off.


## Accounting & shop-management controls v0.7.9

- Added reconstructed FIFO cost flow for sales COGS, sales returns, product-wise profit, customer-wise profit and default inventory valuation. Freight recorded on purchase invoices is allocated proportionally across purchase lines. If historical movements are incomplete or sales pre-date available stock layers, fallback quantities are exposed in Accounting Audit.
- Fixed Profit & Loss so purchase returns are not incorrectly added to profit a second time. P&L, product profit and customer profit now read generated general-ledger/FIFO data and support date filters. Unallocated sale returns without return lines appear separately in product-wise profit.
- Added Accounting Audit for unbalanced journals, skipped source postings, inventory verification, FIFO fallback quantities and customer/supplier opening-balance reconciliation differences.
- Added Customer / Supplier Opening Balances. These party-level balances are detail subledgers and must match aggregate Accounts Receivable / Accounts Payable opening balances; they are not posted twice to the GL.
- Added bank statement balance comparison history. This compares statement ending balance with the POS bank book balance and reports the difference without silently adjusting it. It is not yet a bank-statement CSV import/individual transaction matching workflow.
- Added manual bad-debt provisions, tax entries (accrual, cash/bank tax expense, and payment of recorded tax payable), and straight-line fixed-asset depreciation schedules. Monthly depreciation is generated through the last completed month-end; enter accumulated depreciation as at the opening date per asset.
- Added opening-balance accounts for allowance for doubtful receivables, accumulated depreciation and tax payable.
- Added automatic journal entries for bank transfers, depreciation, bad-debt provisions and tax entries.

### Important accounting limitations

- FIFO reconstruction is only as reliable as the POS movement history. The inferred opening stock quantity is not a substitute for a signed opening stock count and per-product cost approval. Reconcile and approve the inventory valuation before using the Balance Sheet.
- Bank reconciliation currently compares statement closing balance with calculated book balance; individual statement-line import, matching, bank fees and outstanding cheques/deposits are not fully automated.
- Tax entries are manual. No automatic Pakistan FBR sales tax, withholding tax, tax invoice or filing calculations are implemented because the POS invoice schema does not yet record tax classifications/rates. Confirm tax treatment with a qualified accountant.
- Bad-debt provision is supported; customer-specific write-off and recovery workflow remains a separate accounting action. Depreciation uses straight-line only; choose useful life/salvage and opening accumulated depreciation with your accountant.
- Full statutory readiness requires a live end-to-end test on the shop computer, bank/customer/supplier statement reconciliation, stock count approval, audit-period locking and accountant sign-off. This build has syntax checks and isolated SQLite/API smoke tests; the full Express UI was not launched in this environment.
- The ZIP excludes `pos.db`. Back up your production database before installing. Requires Node.js 22+ (uses built-in `node:sqlite`) and `npm install` for Express.

## v0.8.13 dashboard adjustment
Removed the dashboard's separate top date/time bar. The shortcut buttons and date-range filter remain in place; the sidebar and other modules are unchanged.


## v0.8.21
- Sale Return is available as a dedicated sidebar workflow. Search original invoices, return eligible quantities, restore stock on save, and review recent return records with detail view.


## v0.1.0 — Initial StockNexa branding
- Reworked Sale Return product entry to match the compact Sale Invoice form.
- Original invoice products can be searched and added; return quantities are limited to remaining sold quantities.
- Return summary, return date, save and reset controls use the Sale Invoice layout.

# StockNexa POS

**Open-Source Point of Sale and Business Management System**

StockNexa is a web-based Point of Sale (POS) and business management system designed for mobile parts shops, mobile repair businesses, wholesalers and general retail stores.

It brings sales, purchases, inventory, customers, suppliers, banking, accounting and business reports together in one application. StockNexa can run on a local computer and can be accessed by other computers on the same local network.

## Current Release

**Version:** v0.1.0  
**Project Type:** Web-based POS and Business Management  
**Status:** Early open-source release

## Key Features

- Sales invoices with cash and credit payment workflows
- Customer management and customer sale history
- Quotations and quotation-to-invoice conversion
- Purchase invoices and supplier management
- Purchase returns and sale returns
- Product and inventory management
- Stock adjustments and replacement records
- Multiple bank account management
- Cash and bank payment tracking
- Expense management
- Shop assets, owner drawings and capital contributions
- Profit & Loss and Balance Sheet reports
- General Ledger and accounting setup
- Inventory valuation and FIFO-based costing
- Product-wise and customer-wise profit reports
- Product aging and stock adjustment reports
- User management and permissions
- Configurable business settings
- Dashboard with sales summaries and recent invoices
- CSV export and print support for supported reports

## Technology Stack

- Node.js
- Express.js
- HTML
- CSS
- JavaScript
- SQLite
- npm

## Installation

1. Install Node.js 22 or newer.
2. Clone or download this repository.
3. Open a terminal in the project directory.
4. Install dependencies:

   `npm install`

5. Start the application:

   `npm start`

6. Open `http://localhost:3000` in your browser.

For local network access, open the main computer's IP address with port `3000` from another computer connected to the same network.

Windows users can also use the included first-time installation and start scripts.

## Database and Backups

StockNexa uses a local SQLite database named `pos.db`, created in the project directory.

Back up this database regularly. Do not delete or replace it when upgrading an existing installation unless you intend to reset your business data.

## Accounting Disclaimer

StockNexa includes operational accounting and reporting features. Financial reports depend on accurate opening balances, complete transaction history and verified inventory values.

FIFO costing may rely on fallback values when historical stock movement data is incomplete. Bank statement matching is limited, and tax entries are manual. The application should not be treated as a substitute for professional accounting review or statutory tax software.

## Security

Change default login credentials before entering real business data. Restrict access to trusted users and secure the local network and computer hosting the application.

## Open Source

StockNexa is intended to be developed as an open-source POS and business management project.

Contributions, bug reports, feature suggestions and improvements are welcome.

## Roadmap

Planned areas for future development may include:

- Improved accounting reconciliation
- More detailed audit and activity logs
- Enhanced backup and restore tools
- Additional report formats
- Improved security and deployment options
- More configurable business workflows

## License

License: To be selected.

A license should be added after reviewing project ownership and third-party dependencies.

---

**StockNexa — Manage Stock. Control Business. Grow Smarter.**

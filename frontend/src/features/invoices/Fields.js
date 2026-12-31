import { getERPSystem } from "../../utils/envHelper";

export const HOA_QUICK_VIEW_FIELD_KEYS = [
    "requestNo",
    "invoiceNumber",
    "vendorName",
    "vendorId",
    "invoiceDate",
    "totalAmount",
    "paymentTerms",
    "paymentMethod",
    "anyFeeApplicable",
    "feeAmount",
    "expenseType",
    "paymentReference",
    "expenseCategory",
    "loanNumber",
    "memo",
    "printCheckAs",
    "hoaType",
    "mailingAddress",
    "processedDate",
    "clearedDate"
];

export const QUICK_VIEW_CONFIG = [
    {
        section: "Header",
        type: "form",
        fields: [
            { key: "requestNo", label: "Request Number", type: "input", editable: false },
            { key: "vendorId", label: "Vendor Code", type: "input", editable: false, required: true },
            { key: "vendorName", label: "Vendor Name", type: "input", editable: true, required: true },
            { key: "invoiceNumber", label: "Original Invoice Number", type: "input", editable: true, required: true },
            { key: "referenceNumber", label: "Reference Number", type: "input", editable: true, required: getERPSystem() !== "Zoho" },
            { key: "dueDate", label: "Due Date", type: "date", editable: true, required: getERPSystem() !== "Zoho" },
            { key: "postingDate", label: "Posting Date", type: "date", editable: true, required: getERPSystem() !== "Zoho" },
            {
                key: "invoiceCurrency", label: "Invoice Currency", type: "dropdown", editable: true
                // options will be injected dynamically
            },
            {
                key: "exchangeRate", label: "Exchange Rate", type: "input", editable: true,
                visible: (f) => f.invoiceCurrency !== "USD"
            },
            { key: "totalPayable", label: "Total Payable", type: "input", editable: true, required: getERPSystem() !== "Zoho" },
            { key: "memo", label: getERPSystem() === "Zoho" ? "Subject" : "Memo", type: "input", editable: true },
            {
                key: "gstEligibility", label: "GST Eligibility", type: "dropdown", editable: true,
                options: [
                    { label: "Eligible", value: "Eligible" },
                    { label: "Ineligible", value: "Ineligible" }
                ],
                visible: (f, ent) => ent?.gst_applicable === true
            },
            {
                key: "tdsApplicability", label: "TDS Applicability", type: "dropdown", editable: true,
                options: [
                    { label: "Yes", value: "Yes" },
                    { label: "No", value: "No" }
                ],
                visible: (f, ent) => ent?.gst_applicable === true
            },
            {
                key: "tdsSection", label: "TDS Section", type: "dropdown", editable: true,
                visible: (f, ent) => ent?.gst_applicable === true && f.tdsApplicability === "Yes"
                // options will be injected dynamically
            },
            { key: "tdsRate", label: "TDS Rate", type: "input", editable: false, visible: (f, ent) => ent?.gst_applicable === true && f.tdsApplicability === "Yes" },
            {
                key: "lineGrouping", label: "Line Grouping", type: "dropdown", editable: true,
                options: [
                    { label: "Yes", value: "Yes" },
                    { label: "No", value: "No" }
                ]
            },
            // AllFields only ↓
            { key: "amountPaid", label: "Amount Paid", type: "input", editable: true, showInAllFields: true },
            { key: "invoiceType", label: "Invoice Type", type: "input", editable: true, showInAllFields: true },
            { key: "poNumber", label: "PO Number", type: "input", editable: true, showInAllFields: true },
            { key: "costCenter", label: "Cost Center", type: "input", editable: true, showInAllFields: true },
            { key: "serviceStartDate", label: "Service Period Start", type: "date", editable: true, showInAllFields: true },
            { key: "serviceEndDate", label: "Service Period End", type: "date", editable: true, showInAllFields: true },
        ],
    },
    {
        section: "HOA Fields",
        type: "form",
        fields: [
            { key: "requestNo", label: "Request Number", type: "input", editable: false, required: true },
            { key: "invoiceNumber", label: "Original Invoice Number", type: "input", editable: true, required: true },
            { key: "vendorName", label: "Vendor Name", type: "input", editable: true, required: true },
            { key: "vendorId", label: "Vendor Code", type: "input", editable: false, required: true },
            { key: "invoiceDate", label: "Vendor Invoice Date", type: "date", editable: true, required: true },
            { key: "totalAmount", label: "Vendor Invoice Amount", type: "input", editable: true, required: true },
            {
                key: "paymentTerms",
                label: "Payment Term",
                type: "dropdown",
                editable: true,
                required: true,
                options: [
                    { label: "RUSH", value: "RUSH" },
                    { label: "Pay in Next Week's Payment Run", value: "Pay in Next Week's Payment Run" }
                ]
            },
            {
                key: "paymentMethod",
                label: "Payment Method",
                type: "dropdown",
                editable: true,
                required: true,
                options: [
                    { label: "Check", value: "Check" },
                    { label: "ACH", value: "ACH" },
                    { label: "Wire", value: "Wire" }
                ]
            },
            {
                key: "anyFeeApplicable",
                label: "Any Fee Applicable?",
                type: "dropdown",
                editable: true,
                required: true,
                options: [
                    { label: "Yes", value: "Yes" },
                    { label: "No", value: "No" }
                ]
            },
            {
                key: "feeAmount",
                label: "Fee Amount",
                type: "input",
                editable: (f) => String(f?.anyFeeApplicable || f?.feeApplicable || "").trim().toLowerCase() === "yes",
                required: (f) => String(f?.anyFeeApplicable || f?.feeApplicable || "").trim().toLowerCase() === "yes",
            },
            {
                key: "expenseType",
                label: "Expense Type",
                type: "dropdown",
                editable: true,
                required: true,
                options: [
                    { label: "Pass-through", value: "Pass-through" },
                    { label: "Non-Pass-through", value: "Non-Pass-through" }
                ]
            },
            { key: "paymentReference", label: "Payment Reference", type: "input", editable: true, required: true },
            {
                key: "expenseCategory",
                label: "Expense Category",
                type: "dropdown",
                editable: true,
                required: true,
                options: [
                    { label: "HOA", value: "HOA" },
                    { label: "Inspection Fee", value: "Inspection Fee" },
                    { label: "HOA Tax", value: "HOA Tax" }
                ]
            },
            { key: "loanNumber", label: "Loan Number", type: "input", editable: true, required: true },
            { key: "memo", label: getERPSystem() === "Zoho" ? "Subject" : "Memo", type: "input", editable: true },
            { key: "printCheckAs", label: "Print Check As", type: "input", editable: true, required: true },
            {
                key: "hoaType",
                label: "HOA Type",
                type: "dropdown",
                editable: true,
                required: true,
                options: [
                    { label: "BC Fee", value: "BC Fee" },
                    { label: "Maintenance Fee", value: "Maintenance Fee" }
                ]
            },
            { key: "mailingAddress", label: "Mailing Address", type: "input", editable: true, required: true },
            {
                key: "processedDate",
                label: "Processed Date",
                type: "date",
                editable: false,
                visible: (f) => !!f?.processedDate,
            },
            {
                key: "clearedDate",
                label: "Cleared Date",
                type: "date",
                editable: false,
                visible: (f) => !!f?.clearedDate,
            },
        ],
    },
    // AllFields only sections ↓
    {
        section: "Vendor Level",
        type: "form",
        showInAllFields: true,   // entire section hidden in QuickView
        fields: [
            { key: "vendorAddress", label: "Vendor Address", type: "input", editable: true },
            { key: "vendorCountry", label: "Vendor Country", type: "input", editable: true },
            { key: "vendorTaxId", label: "Vendor Tax ID", type: "input", editable: true },
            { key: "vendorEmail", label: "Vendor Email", type: "input", editable: true },
            { key: "vendorPhone", label: "Vendor Phone", type: "input", editable: true },
            { key: "vendorBankName", label: "Vendor Bank Name", type: "input", editable: true },
            { key: "vendorBankAccount", label: "Vendor Bank Account", type: "input", editable: true },
            { key: "vendorContactPerson", label: "Vendor Contact Person", type: "input", editable: true },
        ],
    },
    {
        section: "Buyer Information",
        type: "form",
        showInAllFields: true,
        fields: [
            { key: "clientName", label: "Client Name", type: "input", editable: true },
            { key: "billingAddress", label: "Billing Address", type: "input", editable: true },
            { key: "shippingAddress", label: "Shipping Address", type: "input", editable: true },
            { key: "phoneNumber", label: "Phone Number", type: "input", editable: true },
            { key: "email", label: "Email", type: "input", editable: true },
            { key: "clientTaxId", label: "Client Tax ID", type: "input", editable: true },
            { key: "contactPerson", label: "Contact Person", type: "input", editable: true },
        ],
    },
    {
        section: "Taxes",
        type: "form",
        showInAllFields: true,
        visible: (f, ent) => ent?.gst_applicable === true,
        fields: [
            { key: "totalTaxAmount", label: "Total Tax Amount", type: "input", editable: true },
            { key: "cgst", label: "CGST", type: "input", editable: true },
            { key: "sgst", label: "SGST", type: "input", editable: true },
            { key: "igst", label: "IGST", type: "input", editable: true },
            { key: "withholdingTax", label: "Withholding Tax", type: "input", editable: true },
        ],
    },
    {
        section: "Totals",
        type: "form",
        showInAllFields: true,
        fields: [
            { key: "subtotal", label: "Subtotal", type: "input", editable: true },
            { key: "shippingFees", label: "Shipping / Fees", type: "input", editable: true },
            { key: "surcharges", label: "Surcharges", type: "input", editable: true },
            { key: "totalInvoiceAmount", label: "Total Invoice Amount", type: "input", editable: true },
            { key: "amountDue", label: "Amount Due", type: "input", editable: true },
        ],
    },
    {
        section: "Compliance",
        type: "form",
        showInAllFields: true,
        fields: [
            { key: "notes", label: "Notes / Terms", type: "input", editable: true },
            { key: "qrOrIrn", label: "QR Code / IRN", type: "input", editable: true },
            { key: "companyRegistrationNumber", label: "Company Registration No.", type: "input", editable: true },
        ],
    },
    // Line Items — always shown in both
    {
        section: "Line Items",
        type: "table",
        columns: [
            { key: "description", label: "Description", editable: true },
            { key: "qty", label: "Qty", editable: true },
            { key: "unitPrice", label: "Unit Price", editable: true },
            { key: "discount", label: "Discount", editable: true },
            { key: "netAmount", label: "Net Amount", editable: true },
            { key: "taxAmt", label: "Tax Amt", editable: true },
        ],
    },
];
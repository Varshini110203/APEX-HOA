import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import dayjs from 'dayjs';
import { DownloadOutlined, EyeOutlined, InboxOutlined, SearchOutlined } from '@ant-design/icons';
import { formatCurrency, formatIST } from '../../utils/formatters';
import { exportToExcel } from '../../utils/excelExport';
import { getInvoices, getInvoiceFilterOptions, fetchDeletedInvoices, archiveInvoice } from '../../api/invoiceApi';
import { useInvoiceData } from '../hooks/useInvoiceData';
import { StatusBadge, getStatusLabel, getNextApprover, getFullColumns } from '../invoices/invoiceColumns';
import ArchivedInvoicesTab from '../invoices/ArchivedInvoicesTab';
import DataTable from '../../components/ui/DataTable';
import ExportButton from '../../shared/components/ExportButton';
import AlertModal from '../../shared/components/AlertModal';
import { useAuthStore } from '../../store/authStore';
import { useCommonStore } from '../../store/common.store';
import { useDashboardStore } from '../../store/dashboard.store';
import toast from '../../utils/toast';

const DASHBOARD_TABS = [
    { key: "all", label: "In Progress Invoices" },
    { key: "request_closed", label: "Closed Request Invoices" },
    { key: "delete", label: "Deleted Invoices" },
    { key: "archive", label: "Archived Invoices" },
];

const EXPORT_FILE_NAMES = {
    all: "All_Invoices_Dashboard.xlsx",
    all_status: "All_Status_Invoice_Dashboard.xlsx",
    request_closed: "Closed_Request_Invoices_Dashboard.xlsx",
    delete: "Deleted_Invoices_Dashboard.xlsx",
    archive: "Archived_Invoices_Dashboard.xlsx",
};

const ACCESSOR_TO_DB_FIELD = {
    request_id: "request_id",
    vendor_name: "vendor_name",
    vendor_code: "vendor_code",
    vendor_id: "vendor_id",
    invoice_number: "invoice_number",
    invoice_date: "invoice_date",
    due_date: "due_date",
    loan_number: "loan_number",
    total_amount: "total_amount",
    amount_due: "amount_due",
    payment_terms: "payment_terms",
    payment_method: "payment_method",
    any_fee_applicable: "any_fee_applicable",
    fee_amount: "fee_amount",
    expense_type: "expense_type",
    payment_reference: "payment_reference",
    expense_category: "expense_category",
    processed_date: "processed_date",
    cleared_date: "cleared_date",
    uploaded_by: "uploaded_by",
    status: "status",
    next_approver: "next_approver",
    last_modified_by: "last_modified_by",
    action_time: "updated_at",
    entity: "entity",
    uploaded_at: "uploaded_at",
};

const formatDateOnly = (val) => {
    if (!val) return "-";
    const d = dayjs(val);
    return d.isValid() ? d.format("MM/DD/YYYY") : String(val);
};

const DashboardPage = React.memo(() => {
    const navigate = useNavigate();
    const queryClient = useQueryClient();

    const user = useAuthStore((state) => state.user);
    const activeRole = useAuthStore((state) => state.activeRole);
    const currentRole = (activeRole || user?.role || '').toLowerCase();
    const isAdmin = currentRole.split(',').map((r) => r.trim()).includes('admin');
    const canArchiveRole = useMemo(() => {
        const roles = currentRole.split(',').map((r) => r.trim());
        return roles.some((r) => ['hoa user', 'ap user', 'hoa_user', 'ap_user', 'admin'].includes(r));
    }, [currentRole]);

    const entity = useCommonStore((state) => state.entity);
    const storedPageTab = useDashboardStore((state) => state.activeTab);
    const setPageTab = useDashboardStore((state) => state.setActiveTab);
    const pageTab = (!isAdmin && storedPageTab === "all_status") ? "all" : storedPageTab;
    const apiTab = pageTab;

    const visibleTabs = useMemo(
        () => (isAdmin ? [...DASHBOARD_TABS, { key: "all_status", label: "All Invoices" }] : DASHBOARD_TABS),
        [isAdmin]
    );

    useEffect(() => {
        if (!isAdmin && storedPageTab === "all_status") {
            setPageTab("all");
        }
    }, [isAdmin, storedPageTab, setPageTab]);

    // Table state
    const [skip, setSkip] = useState(0);
    const [limit, setLimit] = useState(15);
    const [sortColumn, setSortColumn] = useState("uploaded_at");
    const [sortDirection, setSortDirection] = useState("desc");
    const [localSearch, setLocalSearch] = useState("");
    const [searchQuery, setSearchQuery] = useState("");
    const [fromDate, setFromDate] = useState("");
    const [toDate, setToDate] = useState("");
    const [columnFilters, setColumnFilters] = useState({});
    const [deletedRecords, setDeletedRecords] = useState([]);
    const [deletedTotal, setDeletedTotal] = useState(0);
    const [deletedParams, setDeletedParams] = useState(null);
    const [archiveModalState, setArchiveModalState] = useState({ isOpen: false, data: null, loading: false });

    const handleTabChange = useCallback((nextTab) => {
        if (nextTab === pageTab) return;
        setPageTab(nextTab);
        setSkip(0);
        setColumnFilters({});
    }, [pageTab, setPageTab]);

    // Debounce search input
    useEffect(() => {
        const timer = setTimeout(() => {
            if (localSearch !== searchQuery) {
                setSearchQuery(localSearch);
                setSkip(0);
            }
        }, 400);
        return () => clearTimeout(timer);
    }, [localSearch, searchQuery]);

    const backendFilters = useMemo(() => {
        const filters = {};
        Object.entries(columnFilters).forEach(([accessor, value]) => {
            if (!value) return;
            const dbField = ACCESSOR_TO_DB_FIELD[accessor] || accessor;

            if (value instanceof Set) {
                if (value.size > 0) {
                    filters[dbField] = Array.from(value);
                }
            } else if (Array.isArray(value)) {
                if (value.length > 0) {
                    filters[dbField] = value;
                }
            } else if (typeof value === 'object' && value.op) {
                if (value.op === 'between') {
                    if (Array.isArray(value.val) && (value.val[0] || value.val[1])) {
                        filters[dbField] = { op: 'between', val: value.val };
                    }
                } else if (value.val !== "" && value.val !== undefined) {
                    filters[dbField] = { op: value.op, val: parseFloat(value.val) };
                }
            } else if (typeof value === 'string' && value.trim()) {
                filters[dbField] = value.trim();
            }
        });
        if (fromDate || toDate) {
            filters.uploaded_at = {
                op: "between",
                val: [
                    fromDate ? `${fromDate} 00:00:00` : "",
                    toDate ? `${toDate} 23:59:59` : "",
                ],
            };
        }
        return filters;
    }, [columnFilters, fromDate, toDate]);

    useEffect(() => {
        setSkip(0);
    }, [columnFilters, fromDate, toDate]);

    // Fetch invoices for the active dashboard tab (disabled on "delete", which uses ArchivedInvoicesTab)
    const { invoices, total, isLoading, refetch } = useInvoiceData({
        skip,
        limit,
        search: searchQuery,
        filters: backendFilters,
        sort_by: sortColumn,
        sort_dir: sortDirection,
        tab: apiTab,
        enabled: pageTab !== "delete",
    });

    const displayTotal = pageTab === "delete" ? deletedTotal : total;

    // Handle view invoice in viewer
    const handleView = useCallback((row) => {
        navigate('/invoices', { state: { viewInvoice: row, from: '/dashboard' } });
    }, [navigate]);

    // Handle archive invoice (for Closed Request Invoices)
    const handleArchive = useCallback((data) => {
        setArchiveModalState({ isOpen: true, data, loading: false });
    }, []);

    const confirmArchive = async () => {
        const { data } = archiveModalState;
        if (!data?.id) return;
        setArchiveModalState(prev => ({ ...prev, loading: true }));
        try {
            await archiveInvoice(data.id);
            toast.success("Invoice archived successfully");
            await queryClient.invalidateQueries({ queryKey: ["dashboard"] });
            await queryClient.invalidateQueries({ queryKey: ["invoices"] });
            refetch();
            setArchiveModalState({ isOpen: false, data: null, loading: false });
        } catch (err) {
            console.error("Archive invoice error:", err);
            toast.error(err?.response?.data?.detail || "Failed to archive invoice");
            setArchiveModalState(prev => ({ ...prev, loading: false }));
        }
    };

    // Export invoices without filtering / pagination limit
    const handleFetchAllForExport = useCallback(async () => {
        try {
            if (pageTab === "delete") {
                const params = deletedParams || {
                    invoice_number: searchQuery || undefined,
                    sort_by: "deleted_at",
                    sort_dir: "desc",
                    filters: {}
                };
                const res = await fetchDeletedInvoices({
                    ...params,
                    skip: 0,
                    limit: -1
                });
                return res?.data || [];
            }

            const res = await getInvoices({
                skip: 0,
                limit: -1,
                show_all: true,
                tab: apiTab,
                filters: Object.keys(backendFilters).length > 0 ? backendFilters : undefined,
                search: searchQuery || undefined,
                sort_by: sortColumn,
                sort_dir: sortDirection
            });
            return res?.data || [];
        } catch (err) {
            console.error("Export fetch error:", err);
            toast.error("Failed to fetch invoices for export.");
            return [];
        }
    }, [pageTab, apiTab, deletedParams, sortColumn, sortDirection, backendFilters, searchQuery]);

    const deletedExportColumns = useMemo(() => (
        getFullColumns(handleView, null, null, currentRole, null, true, true)
    ), [handleView, currentRole]);

    const exportColumns = useMemo(() => [
        { 
            header: "Request Number", 
            accessor: (row) => row.request_id || row.requestNo || row.requestId || "-" 
        },
        { 
            header: "Vendor Name", 
            accessor: (row) => row.vendor_name || row?.vendorName || row?.extracted_data?.vendor_info?.name?.value || "-" 
        },
        { 
            header: "Vendor Code", 
            accessor: (row) => row.vendor_code || row.vendor_id || row.vendorId || "-" 
        },
        { 
            header: "Invoice Number", 
            accessor: (row) => row.invoice_number || row.invoiceNumber || "-" 
        },
        { 
            header: "Vendor Invoice Date", 
            accessor: (row) => row.invoice_date || row.invoiceDate || row?.extracted_data?.invoice_details?.invoice_date?.value || "-" 
        },
        { 
            header: "Due Date", 
            accessor: (row) => row.due_date ? new Date(row.due_date).toLocaleDateString() : "-" 
        },
        { 
            header: "Loan Number", 
            accessor: (row) => row.loan_number || row.loanNumber || row?.extracted_data?.invoice_details?.loan_number?.value || "-" 
        },
        { 
            header: "Vendor Invoice Amount", 
            accessor: (row) => formatCurrency(row.total_amount ?? row.totalAmount ?? row?.extracted_data?.amounts?.total_invoice_amount?.value) 
        },
        { 
            header: "Amount Due", 
            accessor: (row) => formatCurrency(row.amount_due ?? row?.extracted_data?.amounts?.amount_due?.value) 
        },
        { 
            header: "Payment Term", 
            accessor: (row) => row.payment_terms || row.paymentTerms || "-" 
        },
        { 
            header: "Payment Method", 
            accessor: (row) => row.payment_method || row.paymentMethod || "-" 
        },
        { 
            header: "Any Fee Applicable?", 
            accessor: (row) => row.any_fee_applicable || row.anyFeeApplicable || row.feeApplicable || "-" 
        },
        { 
            header: "Fee Amount", 
            accessor: (row) => (row.fee_amount != null || row.feeAmount != null) ? formatCurrency(row.fee_amount ?? row.feeAmount) : "-" 
        },
        { 
            header: "Expense Type", 
            accessor: (row) => row.expense_type || row.expenseType || "-" 
        },
        { 
            header: "Payment Reference", 
            accessor: (row) => row.payment_reference || row.paymentReference || "-" 
        },
        { 
            header: "Expense Category", 
            accessor: (row) => row.expense_category || row.expenseCategory || "-" 
        },
        { 
            header: "Processed Date", 
            accessor: (row) => formatDateOnly(row.processed_date || row.processedDate)
        },
        { 
            header: "Cleared Date", 
            accessor: (row) => formatDateOnly(row.cleared_date || row.clearedDate)
        },
        { 
            header: "Uploaded By", 
            accessor: (row) => row.uploaded_by || "-" 
        },
        { 
            header: "Uploaded At", 
            accessor: (row) => row?.uploaded_at ? formatIST(row.uploaded_at) : "-" 
        },
        { 
            header: "Status", 
            accessor: (row) => getStatusLabel(row.status, row?.current_approver_level, row) 
        },
        { 
            header: "Next Action By", 
            accessor: (row) => getNextApprover(row) 
        },
        { 
            header: "Last Modified By", 
            accessor: (row) => row.last_modified_by || "-" 
        },
        { 
            header: "Action Time", 
            accessor: (row) => formatIST(row?.updated_at) 
        },
        { 
            header: "Entity", 
            accessor: (row) => row.entity || "-" 
        },
    ], []);

    // Handle single invoice Excel download
    const handleDownloadExcel = useCallback((row) => {
        if (!row) return;
        try {
            const cols = pageTab === "archive"
                ? exportColumns.filter((col) => col.header !== "Next Action By")
                : exportColumns;
            const rawName = row.invoice_number || row.request_id || `invoice_${row.id}`;
            const safeName = String(rawName).replace(/[\\/:*?"<>|]/g, "_");
            const timestamp = dayjs().format("YYYY-MM-DD_HH-mm-ss");
            exportToExcel([row], cols, `${safeName}_${timestamp}.xlsx`);
            toast.success(`Invoice ${row.invoice_number || row.id} downloaded as Excel.`);
        } catch (err) {
            console.error("Failed to download invoice Excel:", err);
            toast.error("Failed to download invoice Excel.");
        }
    }, [exportColumns, pageTab]);

    // Table Columns definition: All HOA fields with filtering enabled
    const columns = useMemo(() => {
        const cols = [
            {
                header: "Request ID",
                accessor: "request_id",
                sortable: true,
                filterable: true,
                render: (val, row) => val || row?.requestNo || row?.requestId || "-",
            },
            {
                header: "Vendor Name",
                accessor: "vendor_name",
                sortable: true,
                filterable: true,
                getFilterValue: (row) => row?.vendor_name || row?.vendorName || row?.extracted_data?.vendor_info?.name?.value || "",
                render: (val, row) => val || row?.vendorName || row?.extracted_data?.vendor_info?.name?.value || "-",
            },
            {
                header: "Vendor Code",
                accessor: "vendor_code",
                sortable: true,
                filterable: true,
                getFilterValue: (row) => row?.vendor_code || row?.vendor_id || row?.vendorId || "",
                render: (val, row) => val || row?.vendor_id || row?.vendorId || "-",
            },
            {
                header: "Invoice Number",
                accessor: "invoice_number",
                sortable: true,
                filterable: true,
                render: (val, row) => val || row?.invoiceNumber || "-",
            },
            {
                header: "Vendor Invoice Date",
                accessor: "invoice_date",
                sortable: true,
                filterable: true,
                filterType: 'date',
                render: (val, row) => val ? new Date(val).toLocaleDateString() : (row?.invoiceDate || row?.extracted_data?.invoice_details?.invoice_date?.value || "-"),
            },
            {
                header: "Due Date",
                accessor: "due_date",
                sortable: true,
                filterable: true,
                filterType: 'date',
                render: (val) => val ? new Date(val).toLocaleDateString() : "-",
            },
            {
                header: "Loan Number",
                accessor: "loan_number",
                sortable: true,
                filterable: true,
                getFilterValue: (row) => row?.loan_number || row?.loanNumber || row?.extracted_data?.invoice_details?.loan_number?.value || "",
                render: (val, row) => val || row?.loanNumber || row?.extracted_data?.invoice_details?.loan_number?.value || "-",
            },
            {
                header: "Vendor Invoice Amount",
                accessor: "total_amount",
                sortable: true,
                filterable: true,
                filterType: 'number',
                filterRender: (val) => formatCurrency(val),
                render: (val, row) => formatCurrency(val ?? row?.totalAmount ?? row?.extracted_data?.amounts?.total_invoice_amount?.value),
            },
            {
                header: "Amount Due",
                accessor: "amount_due",
                sortable: true,
                filterable: true,
                filterType: 'number',
                filterRender: (val) => formatCurrency(val),
                render: (val, row) => formatCurrency(val ?? row?.extracted_data?.amounts?.amount_due?.value),
            },
            {
                header: "Payment Term",
                accessor: "payment_terms",
                sortable: true,
                filterable: true,
                render: (val, row) => val || row?.paymentTerms || "-",
            },
            {
                header: "Payment Method",
                accessor: "payment_method",
                sortable: true,
                filterable: true,
                render: (val, row) => val || row?.paymentMethod || "-",
            },
            {
                header: "Any Fee Applicable?",
                accessor: "any_fee_applicable",
                sortable: true,
                filterable: true,
                render: (val, row) => val || row?.anyFeeApplicable || row?.feeApplicable || "-",
            },
            {
                header: "Fee Amount",
                accessor: "fee_amount",
                sortable: true,
                filterable: true,
                filterType: 'number',
                filterRender: (val) => formatCurrency(val),
                render: (val, row) => (val != null || row?.feeAmount != null) ? formatCurrency(val ?? row?.feeAmount) : "-",
            },
            {
                header: "Expense Type",
                accessor: "expense_type",
                sortable: true,
                filterable: true,
                render: (val, row) => val || row?.expenseType || "-",
            },
            {
                header: "Payment Reference",
                accessor: "payment_reference",
                sortable: true,
                filterable: true,
                render: (val, row) => val || row?.paymentReference || "-",
            },
            {
                header: "Expense Category",
                accessor: "expense_category",
                sortable: true,
                filterable: true,
                render: (val, row) => val || row?.expenseCategory || "-",
            },
            {
                header: "Processed Date",
                accessor: "processed_date",
                sortable: true,
                filterable: true,
                filterType: 'date',
                render: (val, row) => formatDateOnly(val || row?.processedDate),
            },
            {
                header: "Cleared Date",
                accessor: "cleared_date",
                sortable: true,
                filterable: true,
                filterType: 'date',
                render: (val, row) => formatDateOnly(val || row?.clearedDate),
            },
            {
                header: "Uploaded By",
                accessor: "uploaded_by",
                sortable: true,
                filterable: true,
                render: (val) => val || "-",
            },
            {
                header: "Uploaded At",
                accessor: "uploaded_at",
                sortable: true,
                filterable: true,
                filterType: 'date',
                getFilterValue: (row) => row?.uploaded_at ? formatIST(row.uploaded_at) : "",
                render: (val) => val ? formatIST(val) : "-",
            },
            {
                header: "Status",
                accessor: "status",
                sortable: true,
                filterable: true,
                filterRender: (val) => getStatusLabel(val),
                render: (val, row) => (
                    <StatusBadge
                        value={val}
                        level={row?.current_approver_level}
                        label={row?.status_label}
                    />
                ),
            },
            {
                header: "Next Action By",
                accessor: "next_approver",
                sortable: false,
                filterable: true,
                getFilterValue: (row) => getNextApprover(row),
                render: (_, row) => getNextApprover(row),
            },
            {
                header: "Last Modified By",
                accessor: "last_modified_by",
                sortable: false,
                filterable: true,
                render: (val) => val || "-",
            },
            {
                header: "Action Time",
                accessor: "action_time",
                sortable: true,
                filterable: true,
                filterType: 'date',
                getFilterValue: (row) => formatIST(row?.updated_at),
                render: (_, row) => formatIST(row?.updated_at),
            },
            {
                header: "Entity",
                accessor: "entity",
                sortable: true,
                filterable: true,
                render: (val) => val || "-",
            },
            {
                header: "Actions",
                accessor: "actions",
                sortable: false,
                filterable: false,
                render: (_, row) => {
                    const canArchive = canArchiveRole && (row.status || '').toLowerCase() === 'request_closed';
                    return (
                        <div className="flex items-center justify-center gap-3">
                            <button
                                onClick={() => handleDownloadExcel(row)}
                                className="text-[#24A1DD] hover:text-[#1d82b2] transition-colors cursor-pointer"
                                title="Download Invoice Excel"
                            >
                                <DownloadOutlined style={{ fontSize: 16 }} />
                            </button>
                            <button
                                onClick={() => handleView(row)}
                                className="text-blue-500 hover:text-blue-700 transition-colors cursor-pointer"
                                title="View Invoice"
                            >
                                <EyeOutlined style={{ fontSize: 16 }} />
                            </button>
                            {canArchive && (
                                <button
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        handleArchive(row);
                                    }}
                                    className="text-emerald-500 hover:text-emerald-700 transition-colors cursor-pointer"
                                    title="Archive"
                                >
                                    <InboxOutlined style={{ fontSize: 14 }} />
                                </button>
                            )}
                        </div>
                    );
                },
            },
        ];

        const visibleCols = pageTab === "archive"
            ? cols.filter(col => col.accessor !== "next_approver")
            : cols;

        return visibleCols.map(col => ({
            ...col,
            onGetOptions: col.filterable ? async (accessor, search) => {
                const dbField = ACCESSOR_TO_DB_FIELD[accessor] || accessor;
                const otherFilters = { ...backendFilters };
                delete otherFilters[dbField];
                return await getInvoiceFilterOptions(dbField, otherFilters, apiTab, search);
            } : undefined
        }));
    }, [handleDownloadExcel, handleView, handleArchive, canArchiveRole, backendFilters, pageTab, apiTab]);

    return (
        <div className="h-full flex flex-col overflow-hidden bg-[#F7F7F7] p-3 gap-3">
            {/* Top Toolbar: Tabs on first line, Search & Download All on next line */}
            <div className="shrink-0 bg-white rounded-lg shadow-sm border border-gray-200 px-4 py-2.5 flex flex-col gap-2.5">
                <div className="flex flex-wrap items-center gap-3">
                    <div style={{ display: "flex", flexWrap: "wrap", border: "1px solid #D9D9D9", borderRadius: "4px", overflow: "hidden", background: "#FFFFFF", boxShadow: "0 1px 2px rgba(0,0,0,0.03)" }}>
                        {visibleTabs.map(({ key, label }, index, arr) => {
                            const isActive = pageTab === key;
                            return (
                                <button
                                    key={key}
                                    onClick={() => handleTabChange(key)}
                                    style={{
                                        padding: "8px 16px",
                                        whiteSpace: "nowrap",
                                        fontSize: 14,
                                        fontWeight: isActive ? 700 : 500,
                                        color: "black",
                                        background: isActive ? "#BAE7FF" : "#FFFFFF",
                                        border: "none",
                                        borderRight: index < arr.length - 1 ? "1px solid #D9D9D9" : "none",
                                        cursor: "pointer",
                                        transition: "background-color 0.2s, color 0.2s",
                                        outline: "none",
                                        display: "flex",
                                        alignItems: "center",
                                        justifyContent: "center",
                                    }}
                                    onMouseEnter={(e) => { if (!isActive) e.currentTarget.style.background = "#FAFAFA"; }}
                                    onMouseLeave={(e) => { if (!isActive) e.currentTarget.style.background = "#FFFFFF"; }}
                                >
                                    {label}
                                </button>
                            );
                        })}
                    </div>
                    <span className="text-xs bg-[#24A1DD]/10 text-[#24A1DD] px-2.5 py-1 rounded-full font-semibold whitespace-nowrap">
                        {displayTotal} {displayTotal === 1 ? 'Invoice' : 'Invoices'}
                    </span>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-3">
                    {/* Uploaded At Date Range */}
                    <div className="flex items-center gap-2">
                        <span className="text-xs font-medium text-gray-500 whitespace-nowrap">From</span>
                        <input
                            type="date"
                            aria-label="From Date"
                            value={fromDate}
                            max={toDate || undefined}
                            onChange={(e) => setFromDate(e.target.value)}
                            className="px-2.5 py-1.5 text-sm bg-gray-50 border border-gray-200 rounded-md focus:outline-none focus:border-[#24A1DD] focus:bg-white transition-colors text-gray-700"
                        />
                        <span className="text-xs font-medium text-gray-500 whitespace-nowrap">To</span>
                        <input
                            type="date"
                            aria-label="To Date"
                            value={toDate}
                            min={fromDate || undefined}
                            onChange={(e) => setToDate(e.target.value)}
                            className="px-2.5 py-1.5 text-sm bg-gray-50 border border-gray-200 rounded-md focus:outline-none focus:border-[#24A1DD] focus:bg-white transition-colors text-gray-700"
                        />
                        {(fromDate || toDate) && (
                            <button
                                type="button"
                                onClick={() => { setFromDate(""); setToDate(""); }}
                                className="text-xs text-[#24A1DD] hover:text-[#1d82b2] font-medium px-1.5 py-1 cursor-pointer whitespace-nowrap"
                                title="Clear date filter"
                            >
                                Clear
                            </button>
                        )}
                    </div>

                    {/* Search Input */}
                    <div className="relative w-44 sm:w-48">
                        <SearchOutlined className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                        <input
                            type="text"
                            placeholder={pageTab === "delete" ? "Search deleted..." : "Search invoices"}
                            value={localSearch}
                            onChange={(e) => setLocalSearch(e.target.value)}
                            className="w-full pl-9 pr-3 py-1.5 text-sm bg-gray-50 border border-gray-200 rounded-md focus:outline-none focus:border-[#24A1DD] focus:bg-white transition-colors"
                        />
                    </div>

                    {/* Export to Excel Button */}
                    <ExportButton
                        data={pageTab === "delete" ? deletedRecords : invoices}
                        fetchData={handleFetchAllForExport}
                        columns={pageTab === "delete" ? deletedExportColumns : exportColumns}
                        fileName={EXPORT_FILE_NAMES[pageTab] || "All_Invoices_Dashboard.xlsx"}
                        label="Download All"
                        className="!w-auto !h-9 !px-4 whitespace-nowrap shrink-0"
                    />
                </div>
            </div>

            {/* Invoices Table */}
            {pageTab === "delete" ? (
                <ArchivedInvoicesTab
                    key={`${entity || "default"}-delete`}
                    onView={handleView}
                    onDataChange={setDeletedRecords}
                    onTotalChange={setDeletedTotal}
                    onParamsChange={setDeletedParams}
                    externalSearch={searchQuery}
                    externalFromDate={fromDate}
                    externalToDate={toDate}
                    userRole={currentRole}
                    embedded={true}
                />
            ) : (
                <div className="flex-1 min-h-0 flex flex-col bg-white rounded-lg shadow-sm border border-gray-200 p-3 overflow-hidden">
                    <DataTable
                        columns={columns}
                        data={invoices ?? []}
                        loading={isLoading}
                        totalItems={total}
                        currentPage={Math.floor(skip / limit) + 1}
                        itemsPerPage={limit}
                        onPageChange={(page) => setSkip((page - 1) * limit)}
                        onItemsPerPageChange={(newLimit) => {
                            setLimit(newLimit);
                            setSkip(0);
                        }}
                        sortColumn={sortColumn}
                        sortDirection={sortDirection}
                        onSort={(col, dir) => {
                            setSortColumn(col);
                            setSortDirection(dir);
                        }}
                        maxHeight="calc(100vh - 310px)"
                        stickyHeader={true}
                        enableColumnFilters={true}
                        columnFilters={columnFilters}
                        onColumnFiltersChange={setColumnFilters}
                        transparent={true}
                    />
                </div>
            )}

            <AlertModal
                isOpen={archiveModalState.isOpen}
                onClose={() => setArchiveModalState({ isOpen: false, data: null, loading: false })}
                onConfirm={confirmArchive}
                title="Archive Invoice?"
                message="Are you sure you want to archive this invoice?"
                confirmText="Archive"
                cancelText="Cancel"
                type="info"
                loading={archiveModalState.loading}
                confirmBtnVariant="primary"
            />
        </div>
    );
});

export default DashboardPage;

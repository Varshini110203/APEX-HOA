import { create } from "zustand";
import { getERPSystem } from "../utils/envHelper";

const roundTo2 = (num) => Math.round((num + Number.EPSILON) * 100) / 100;

export const useInvoiceStore = create((set, get) => ({

    invoiceSection: 1,
    setInvoiceSection: (section) => set({ invoiceSection: section }),

    navigationOrigin: null,
    setNavigationOrigin: (origin) => set({ navigationOrigin: origin }),

    entityList: [],
    setEntityList: (entities) => set({ entityList: entities }),

    selectedEntity: null,
    setSelectedEntity: (entity) => set({ selectedEntity: entity }),

    view: "condensed",
    setView: (view) => set((state) => (state.view === view ? state : { view })),

    searchQuery: "",
    setSearchQuery: (query) =>
        set((state) => {
            if (state.searchQuery === query && state.skip === 0) return state;
            return { searchQuery: query, skip: 0 };
        }),

    sortColumn: "uploaded_at",
    sortDirection: "desc",
    setSort: (column, direction) =>
        set((state) => {
            if (state.sortColumn === column && state.sortDirection === direction) return state;
            return { sortColumn: column, sortDirection: direction };
        }),

    skip: 0,
    setSkip: (skip) => set((state) => (state.skip === skip ? state : { skip })),

    limit: 15,
    setLimit: (limit) => set((state) => (state.limit === limit ? state : { limit })),

    viewInvoiceId: null,
    setViewInvoiceId: (id) => set({ viewInvoiceId: id }),

    isPreviewLoading: false,
    setIsPreviewLoading: (loading) => set((state) => (state.isPreviewLoading === loading ? state : { isPreviewLoading: loading })),

    fileName: "",
    setFileName: (name) => set({ fileName: name }),

    isModalOpen: false,
    setIsModalOpen: (open) => set({ isModalOpen: open }),

    // Invoice View Screen State
    tabList: ["Quick View", "All Fields", "GL Summary", "Workflow", "Audit Trail", "Coding", "Attachments"],

    invoiceActiveTab: "Quick View",
    setInvoiceActiveTab: (tab) => set({ invoiceActiveTab: tab }),

    selectedVendorId: null,
    setSelectedVendorId: (vendorId) => set({ selectedVendorId: vendorId }),

    // =============================
    //  QUICK VIEW - FORM DATA
    // =============================
    quickViewFormData: {
        requestNo: "",
        requestId: "",
        vendorId: "",
        vendorName: "",
        invoiceNumber: "",
        referenceNumber: "",
        invoiceDate: "",
        dueDate: "",
        paymentTerms: "",
        invoiceCurrency: "USD",
        exchangeRate: "",
        totalAmount: "",
        totalPayable: "",
        amountPaid: "",
        memo: "",
        invoiceType: "",
        poNumber: "",
        paymentMethod: "",
        costCenter: "",
        serviceStartDate: "",
        serviceEndDate: "",
        vendorAddress: "",
        vendorCountry: "",
        vendorTaxId: "",
        vendorEmail: "",
        vendorPhone: "",
        vendorBankName: "",
        vendorBankAccount: "",
        vendorContactPerson: "",
        clientName: "",
        billingAddress: "",
        shippingAddress: "",
        phoneNumber: "",
        email: "",
        clientTaxId: "",
        contactPerson: "",
        totalTaxAmount: "",
        cgst: "",
        sgst: "",
        igst: "",
        withholdingTax: "",
        subtotal: "",
        shippingFees: "",
        surcharges: "",
        totalInvoiceAmount: "",
        amountDue: "",
        notes: "",
        qrOrIrn: "",
        companyRegistrationNumber: "",
        gstEligibility: "",
        tdsApplicability: "",
        tdsRate: "",
        tdsSection: "",
        lineGrouping: "",
        anyFeeApplicable: "",
        feeAmount: "",
        expenseType: "",
        paymentReference: "",
        expenseCategory: "",
        loanNumber: "",
        printCheckAs: "",
        hoaType: "",
        mailingAddress: "",
        processedDate: "",
        clearedDate: "",
        vendorCode: "",
        paymentTerm: "",
    },

    isDuplicate: false,
    setIsDuplicate: (isDuplicate) => set({ isDuplicate }),

    duplicateMessage: "",
    setDuplicateMessage: (msg) => set({ duplicateMessage: msg }),

    // ─────────────────────────────────────────────────────────────────────────
    // _syncSystemRows
    //
    // Rebuilds the GST and (conditionally) TDS system rows at the END of
    // the line-items list.
    //
    // GUARD: if isModified === true the invoice was already saved with
    // calculated values, so we preserve whatever is in the system rows
    // and do NOT recalculate.
    //
    // NOTE: This function never touches regular rows or applies line grouping.
    // Line grouping is handled exclusively in setQuickViewLineItems (load time).
    // ─────────────────────────────────────────────────────────────────────────
    _syncSystemRows: (formData, lineItems, isModified = false) => {
        if (!formData || !lineItems?.length) return lineItems ?? [];

        const regularItems = lineItems.filter(i => !i.isSystemRow);
        const existingGstRow = lineItems.find(i => i.type === "GST");
        const existingTdsRow = lineItems.find(i => i.type === "TDS");

        const entityMaster = get().entityMaster;
        const isEntityGstApplicable = entityMaster?.gst_applicable === true;
        const isGstDeleted = formData?.isGstDeleted === true || formData?.isGstDeleted === "true";
        const isGstApplicable = isEntityGstApplicable && !isGstDeleted;
        const gstLabel = getERPSystem() === "Zoho" ? "Total VAT" : "Total GST";

        if (isModified) {
            // Preserve saved system rows exactly as-is if GST is applicable
            const gstRow = existingGstRow ? {
                ...existingGstRow,
                description: gstLabel,
            } : (isGstApplicable ? {
                id: "gst-row",
                type: "GST",
                description: gstLabel,
                qty: 1,
                unitPrice: 0,
                discount: 0,
                netAmount: 0,
                taxAmt: 0,
                isSystemRow: true,
                isNetAmountOverridden: false,
            } : null);

            const systemRows = [
                ...(isGstApplicable && gstRow ? [gstRow] : []),
                ...(isGstApplicable && existingTdsRow ? [existingTdsRow] : [])
            ];
            return [...regularItems, ...systemRows];
        }

        // Recalculate from form fields
        const gstValue = parseFloat(formData?.totalTaxAmount || 0);
        const tdsRate = parseFloat(formData?.tdsRate || 0);
        const totalInvoiceAmount = parseFloat(
            formData?.totalInvoiceAmount || formData?.total_invoice_amount || 0
        );
        const tdsValue = roundTo2(-Math.abs(tdsRate * totalInvoiceAmount));
        const isTdsApplicable = isEntityGstApplicable && formData?.tdsApplicability === "Yes";

        const gstRow = isGstApplicable ? {
            id: "gst-row",
            type: "GST",
            description: gstLabel,
            qty: 1,
            unitPrice: gstValue,
            discount: 0,
            netAmount: gstValue,
            taxAmt: 0,
            isSystemRow: true,
            isNetAmountOverridden: false,
        } : null;

        const tdsRow = {
            id: "tds-row",
            type: "TDS",
            description: "TDS Deduction",
            qty: 1,
            unitPrice: tdsValue,
            discount: 0,
            netAmount: tdsValue,
            taxAmt: 0,
            isSystemRow: true,
            isNetAmountOverridden: false,
        };

        const systemRows = [...(gstRow ? [gstRow] : []), ...(isTdsApplicable ? [tdsRow] : [])];
        return [...regularItems, ...systemRows];
    },

    isVendorSynced: false,
    originalLineItems: [],

    // ─────────────────────────────────────────────────────────────────────────
    // _applyLineGrouping
    //
    // Merges all regular rows into a single grouped row (first row's
    // description, summed numeric fields). Only called at initial load
    // when isModified === false and lineGrouping === "Yes".
    //
    // System rows are always passed through untouched.
    // ─────────────────────────────────────────────────────────────────────────
    _applyLineGrouping: (items, formData) => {
        const isLineGrouped = formData?.lineGrouping === "Yes";
        const isModified = formData?.isModified;

        // DO NOT group if already saved
        if (!isLineGrouped) return items;

        const regularItems = items.filter(i => !i.isSystemRow);
        const systemRows = items.filter(i => i.isSystemRow);

        if (regularItems.length === 0) return items;

        const firstRow = regularItems[0];

        const groupedRow = {
            ...firstRow,
            id: "grouped-1",
            description: firstRow.description, //  keep first row desc
            qty: roundTo2(regularItems.reduce((s, r) => s + (Number(r.qty) || 0), 0)),
            unitPrice: roundTo2(regularItems.reduce((s, r) => s + (Number(r.unitPrice) || 0), 0)),
            discount: roundTo2(regularItems.reduce((s, r) => s + (Number(r.discount) || 0), 0)),
            netAmount: roundTo2(regularItems.reduce((s, r) => s + (Number(r.netAmount) || 0), 0)),
            taxAmt: roundTo2(regularItems.reduce((s, r) => s + (Number(r.taxAmt) || 0), 0)),
            isNetAmountOverridden: false,
        };

        return [groupedRow, ...systemRows];
    },

    // ── Update single field ──────────────────────────────────────────────────
    setQuickViewField: (key, value) =>
        set((state) => {
            const updatedFormData = {
                ...state.quickViewFormData,
                [key]: value,
            };

            // Removed memo/notes sync because they are separate fields

            // Sync requestNo and requestId
            if (key === "requestNo") updatedFormData.requestId = value;
            if (key === "requestId") updatedFormData.requestNo = value;

            // Sync totalAmount and totalInvoiceAmount since they also represent the same field
            if (key === "totalAmount") updatedFormData.totalInvoiceAmount = value;
            if (key === "totalInvoiceAmount") updatedFormData.totalAmount = value;

            // Sync vendorId and vendorCode
            if (key === "vendorId") updatedFormData.vendorCode = value;
            if (key === "vendorCode") updatedFormData.vendorId = value;

            // Sync paymentTerms and paymentTerm
            if (key === "paymentTerms") updatedFormData.paymentTerm = value;
            if (key === "paymentTerm") updatedFormData.paymentTerms = value;

            // Reset fee amount if fee applicable is No
            if ((key === "anyFeeApplicable" || key === "feeApplicable") && String(value || "").toLowerCase() !== "yes") updatedFormData.feeAmount = "";

            return { quickViewFormData: updatedFormData };
        }),


    // ── Replace full form (used on initial load & vendor sync) ───────────────
    setQuickViewFormData: (dataOrUpdater) =>
        set((state) => {
            const updatedFormData =
                typeof dataOrUpdater === "function"
                    ? dataOrUpdater(state.quickViewFormData)
                    : dataOrUpdater;

            return { quickViewFormData: updatedFormData };
        }),

    setInvoiceData: (data, shouldDiscard = false) => {
        if (!data) return;

        const state = get();
        const currentFormData = shouldDiscard ? {} : state.quickViewFormData;
        const currentVendorId = shouldDiscard ? null : state.selectedVendorId;

        const removeCurrencyFormat = (value) => {
            if (!value) return 0;
            return Number(value.toString().replace(/[^0-9.]/g, ""));
        };

        const isModified = !!data?.extracted_data?.isModified;
        const reqId = data.request_id ?? data.requestNo ?? data.requestId ?? data.extracted_data?.invoice_details?.request_id?.value ?? "";

        const formData = {
            isModified,
            requestNo: reqId,
            requestId: reqId,
            vendorId: data.extracted_data?.vendor_info?.vendor_id?.value ?? "",
            vendorName: data.extracted_data?.vendor_info?.name?.value ?? "",
            invoiceNumber: data.invoice_number ?? "",
            referenceNumber: data.extracted_data?.invoice_details?.reference_number?.value ?? "",
            invoiceDate: data.extracted_data?.invoice_details?.invoice_date?.value ?? "",
            dueDate: data.extracted_data?.invoice_details?.due_date?.value ?? "",
            postingDate: data.posting_date ?? "",
            paymentTerms: data.extracted_data?.invoice_details?.payment_terms?.value ?? "",
            invoiceCurrency: data.extracted_data?.invoice_details?.currency?.value || "USD",
            exchangeRate: data.exchange_rate ?? "",

            totalAmount: data.extracted_data?.amounts?.total_invoice_amount?.value ?? "",
            totalPayable: data.extracted_data?.amounts?.amount_due?.value ?? "",
            amountPaid: data.extracted_data?.amounts?.amount_paid?.value ?? "",
            memo: data.extracted_data?.additional_info?.memo?.value ?? "",

            invoiceType: data.extracted_data?.invoice_details?.type?.value ?? "",
            poNumber: data.extracted_data?.invoice_details?.po_number?.value ?? "",
            paymentMethod: data.payment_method ?? data.extracted_data?.invoice_details?.payment_method?.value ?? "",
            paymentTerms: data.payment_terms ?? data.extracted_data?.invoice_details?.payment_terms?.value ?? "",
            paymentTerm: data.payment_terms ?? data.payment_term ?? data.extracted_data?.invoice_details?.payment_term?.value ?? data.extracted_data?.invoice_details?.payment_terms?.value ?? "",
            vendorCode: data.vendor_code ?? data.extracted_data?.vendor_info?.vendor_id?.value ?? data.vendor_id ?? "",
            anyFeeApplicable: data.any_fee_applicable ?? data.extracted_data?.invoice_details?.any_fee_applicable?.value ?? data.extracted_data?.additional_info?.any_fee_applicable?.value ?? "",
            feeAmount: data.fee_amount !== undefined && data.fee_amount !== null ? data.fee_amount : (data.extracted_data?.amounts?.fee_amount?.value ?? ""),
            expenseType: data.expense_type ?? data.extracted_data?.invoice_details?.expense_type?.value ?? "",
            paymentReference: data.payment_reference ?? data.extracted_data?.invoice_details?.payment_reference?.value ?? "",
            expenseCategory: data.expense_category ?? data.extracted_data?.invoice_details?.expense_category?.value ?? "",
            loanNumber: data.loan_number ?? data.extracted_data?.invoice_details?.loan_number?.value ?? data.extracted_data?.additional_info?.loan_number?.value ?? "",
            printCheckAs: data.print_check_as ?? data.extracted_data?.invoice_details?.print_check_as?.value ?? "",
            hoaType: data.hoa_type ?? data.extracted_data?.invoice_details?.hoa_type?.value ?? "",
            mailingAddress: data.mailing_address ?? data.extracted_data?.invoice_details?.mailing_address?.value ?? "",
            processedDate: data.processed_date ?? "",
            clearedDate: data.cleared_date ?? "",
            costCenter: data.extracted_data?.invoice_details?.cost_center?.value ?? "",

            serviceStartDate: data.extracted_data?.service_period?.start_date?.value ?? "",
            serviceEndDate: data.extracted_data?.service_period?.end_date?.value ?? "",

            vendorAddress: data.extracted_data?.vendor_info?.address?.value ?? "",
            vendorCountry: data.extracted_data?.vendor_info?.country?.value ?? "",
            vendorTaxId: data.extracted_data?.vendor_info?.tax_id?.value ?? "",
            vendorEmail: data.extracted_data?.vendor_info?.contact_email?.value ?? "",
            vendorPhone: data.extracted_data?.vendor_info?.phone?.value ?? "",
            vendorBankName: data.extracted_data?.vendor_info?.bank_name?.value ?? "",
            vendorBankAccount: data.extracted_data?.vendor_info?.bank_account_number?.value ?? "",
            vendorContactPerson: data.extracted_data?.vendor_info?.contact_person?.value ?? "",

            clientName: data.extracted_data?.client_info?.name?.value ?? "",
            billingAddress: data.extracted_data?.client_info?.billing_address?.value ?? "",
            shippingAddress: data.extracted_data?.client_info?.shipping_address?.value ?? "",
            phoneNumber: data.extracted_data?.client_info?.phone?.value ?? "",
            email: data.extracted_data?.client_info?.email?.value ?? "",
            clientTaxId: data.extracted_data?.client_info?.tax_id?.value ?? "",
            contactPerson: data.extracted_data?.client_info?.contact_person?.value ?? "",

            totalTaxAmount: removeCurrencyFormat(data.extracted_data?.amounts?.total_tax_amount?.value),
            cgst: data.extracted_data?.amounts?.CGST?.value ?? "",
            sgst: data.extracted_data?.amounts?.SGST?.value ?? "",
            igst: data.extracted_data?.amounts?.IGST?.value ?? "",
            withholdingTax: data.extracted_data?.amounts?.withholding_tax?.value ?? "",

            subtotal: removeCurrencyFormat(data.extracted_data?.amounts?.subtotal?.value),
            shippingFees: data.extracted_data?.amounts?.shipping_handling_fees?.value ?? "",
            surcharges: data.extracted_data?.amounts?.surcharges?.value ?? "",
            totalInvoiceAmount: removeCurrencyFormat(data.extracted_data?.amounts?.total_invoice_amount?.value),
            amountDue: removeCurrencyFormat(data.extracted_data?.amounts?.amount_due?.value),

            notes: data.extracted_data?.additional_info?.notes_terms?.value ?? "",
            qrOrIrn: data.extracted_data?.additional_info?.qr_code_irn?.value ?? "",
            companyRegistrationNumber: data.extracted_data?.additional_info?.company_registration_number?.value ?? "",

            // Restore user overrides saved in extracted_data; fall back to currentFormData only for same-vendor loads
            gstEligibility:
                data.extracted_data?.amounts?.gst_eligibility?.value ||
                ((currentVendorId === data.vendor_id) ? (currentFormData.gstEligibility || "") : ""),
            tdsApplicability: data.extracted_data?.amounts?.tds_applicability?.value ?? "",
            tdsRate: data.extracted_data?.amounts?.tds_rate?.value ?? "",
            tds_percentage: parseFloat(data.extracted_data?.amounts?.tds_rate?.value || 0),
            tdsSection: data.extracted_data?.amounts?.tds_section?.value ?? "",
            lineGrouping:
                data.extracted_data?.amounts?.line_grouping?.value ||
                ((currentVendorId === data.vendor_id) ? (currentFormData.lineGrouping || "") : ""),
            isGstDeleted: data.extracted_data?.amounts?.is_gst_deleted?.value ?? false,
        };

        const isGstApplicable = state.entityMaster?.gst_applicable === true;

        const items = data?.extracted_data?.Items?.value || [];
        const mappedItems = items
            .map((item, index) => {
                const desc = item.description?.value || "";
                const netAmount = Number(item.amount?.value) || 0;
                const qty = Number(item.qty?.value ?? item.quantity?.value) || 0;
                const unitPrice = Number(item.unit_price?.value) || 0;
                const discount = Number(item.discount?.value) || 0;
                const taxAmt = Number(item.tax_amount?.value) || 0;

                const isGst = desc === "Total GST" || desc === "Total VAT" || desc === "Total Tax";
                const isTds = desc === "TDS Deduction";
                const rowDescription = isGst ? (getERPSystem() === "Zoho" ? "Total VAT" : "Total GST") : desc;

                return {
                    id: isGst ? "gst-row" : isTds ? "tds-row" : index + 1,
                    type: isGst ? "GST" : isTds ? "TDS" : undefined,
                    description: rowDescription,
                    qty,
                    unitPrice: isGst || isTds ? netAmount : unitPrice,
                    discount,
                    netAmount,
                    taxAmt,
                    isSystemRow: isGst || isTds,
                    isNetAmountOverridden: false,
                    lineType: item.line_type?.value || "Expense",
                    glCode: item.gl_code?.value || "",
                    lob: item.lob?.value || "",
                    department: item.department?.value || "",
                    customer: item.customer?.value || "",
                    item: item.item?.value || "",
                };
            })
            .filter(item => {
                if ((item.type === "GST" || item.type === "TDS") && !isGstApplicable) return false;
                return true;
            });

        // ── Enrich coding fields from lineItemsSnapshot ───────────────────────
        // The backend says "extracted_data.Items always has empty gl_code/lob/
        // department because those are never written back to the nested Items
        // structure" — lineItemsSnapshot is the authoritative coding source.
        // Mirror the backend's snapshot-first lookup (by description then index)
        // so that Refresh / initial load for approvers never wipes coding fields.
        const snapshot = data?.extracted_data?.lineItemsSnapshot || [];
        if (snapshot.length > 0) {
            const snapByDesc = {};
            const snapByIdx  = {};
            snapshot.forEach((s, i) => {
                const key = (s.description || "").trim().toLowerCase();
                if (key) snapByDesc[key] = s;
                snapByIdx[i] = s;
            });
            mappedItems.forEach((row, i) => {
                if (row.isSystemRow) return; // leave GST/TDS rows alone
                const key = (row.description || "").trim().toLowerCase();
                const snap = snapByDesc[key] || snapByIdx[i] || null;
                if (!snap) return;
                if (!row.glCode     && snap.glCode)     row.glCode     = snap.glCode;
                if (!row.lob        && snap.lob)        row.lob        = snap.lob;
                if (!row.department && snap.department) row.department = snap.department;
                if (!row.customer   && snap.customer)   row.customer   = snap.customer;
                if (!row.item       && snap.item)       row.item       = snap.item;
                if (!row.lineType   && snap.lineType)   row.lineType   = snap.lineType;
            });
        }

        const originalItems = data?.extracted_data?.OriginalItems?.value || [];
        const mappedOriginalItems = originalItems.length
            ? originalItems.map((item, index) => ({
                id: index + 1,
                description: item.description?.value || "",
                qty: Number(item.qty?.value ?? item.quantity?.value) || 0,
                unitPrice: Number(item.unit_price?.value) || 0,
                discount: Number(item.discount?.value) || 0,
                netAmount: Number(item.amount?.value) || 0,
                taxAmt: Number(item.tax_amount?.value) || 0,
                isNetAmountOverridden: false,
                glCode: item.gl_code?.value || "",
                lob: item.lob?.value || "",
                department: item.department?.value || "",
                customer: item.customer?.value || "",
                item: item.item?.value || "",
                lineType: item.line_type?.value || "Expense",
            }))
            : mappedItems.filter(i => !i.isSystemRow);

        set({
            activeInvoiceData: data,
            selectedVendorId: data.vendor_id,
            quickViewFormData: formData,
            lineItems: mappedItems,
            originalLineItems: mappedOriginalItems,
            isVendorSynced: false,
            isEditingEnabled: Boolean(data?.is_editing_enabled),
        });
    },

    resetQuickView: () => set({
        quickViewFormData: {},
        originalLineItems: [],
        selectedVendorId: null,
        activeInvoiceData: null,
        isPreviewLoading: false,
        isVendorSynced: false,
        isEditingEnabled: false,
    }),

    // =============================
    // PDF HIGHLIGHT
    // =============================
    highlightedField: null,
    setHighlightedField: (field) => set({ highlightedField: field }),

    isEditingEnabled: false,
    setIsEditingEnabled: (val) => set({ isEditingEnabled: val }),

    activeInvoiceData: null,
    setActiveInvoiceData: (data) => set({ activeInvoiceData: data }),

    entityMaster: {},
    setEntityMaster: (data) => set({ entityMaster: data }),

    lineItems: [],
    setLineItems: (itemsOrUpdater) =>
        set((state) => {
            const nextLineItems = typeof itemsOrUpdater === "function"
                ? itemsOrUpdater(state.lineItems)
                : itemsOrUpdater;

            return { lineItems: nextLineItems };
        }),

    // Helper to sync a single field change from a visible row to the underlying original rows
    syncFieldToOriginals: (rowId, key, value) =>
        set((state) => {
            const isGrouped = state.quickViewFormData?.lineGrouping === "Yes";
            const updatedOriginals = state.originalLineItems.map(orig => {
                // If grouped, any edit to the (only) row applies to ALL originals
                // If not grouped, we match by ID
                if (isGrouped || orig.id === rowId) {
                    return { ...orig, [key]: value };
                }
                return orig;
            });
            return { originalLineItems: updatedOriginals };
        }),

    resetInvoiceStore: () => set({
        invoiceSection: 1,
        isModalOpen: false,
        viewInvoiceId: null,
        fileName: "",
        invoiceActiveTab: "Quick View",
        quickViewFormData: {},
        lineItems: [],
        activeInvoiceData: null,
        isVendorSynced: false,
        isEditingEnabled: false,
    }),
}));

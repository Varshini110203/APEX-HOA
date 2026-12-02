import React, { useEffect } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { useInvoiceStore } from '../store/invoice.store';
import useAdminStore from '../store/useAdminStore';
import SessionTimeoutHandler from './SessionTimeoutHandler';

const ProtectedRoute = () => {
    const token = useAuthStore((state) => state.token);
    const user = useAuthStore((state) => state.user);
    const activeRole = useAuthStore((state) => state.activeRole);
    const navigation = useAdminStore((state) => state.navigation);
    const fetchSettings = useAdminStore((state) => state.fetchSettings);
    const loading = useAdminStore((state) => state.loading);
    const invoiceSection = useInvoiceStore((state) => state.invoiceSection);
    const navigationOrigin = useInvoiceStore((state) => state.navigationOrigin);
    const location = useLocation();

    useEffect(() => {
        if (token && user?.ispasswordchange !== false && navigation.length === 0 && !loading) {
            fetchSettings();
        }
    }, [token, user?.ispasswordchange, navigation.length, loading, fetchSettings]);

    if (!token) {
        return <Navigate to="/login" state={{ from: location }} replace />;
    }

    const currentPath = location.pathname;

    // Force users with unchanged default password to stay on first-time password change page
    if (user?.ispasswordchange === false) {
        if (currentPath !== '/change-password-first-time') {
            return <Navigate to="/change-password-first-time" state={{ email: user?.email }} replace />;
        }
        return (
            <>
                <SessionTimeoutHandler />
                <Outlet />
            </>
        );
    }

    if (loading && navigation.length === 0) {
        return null;
    }

    // Role-based route protection
    // If navigation is loaded, check if current path is allowed for user role
    
    // Skip protection for main entry points or if navigation hasn't loaded yet
    if (navigation.length > 0 && currentPath !== '/select-entity' && currentPath !== '/select-role' && currentPath !== '/change-password-first-time') {
        // Use activeRole if available, otherwise fallback to first role from user.role string
        const userActiveRole = activeRole ? activeRole.toLowerCase().trim() : (user?.role?.split(',')[0]?.trim()?.toLowerCase() || '');
        const userDept = user?.department?.toLowerCase() || '';

        const isArUser = userActiveRole === 'ar user' || userActiveRole === 'ar_user' || userActiveRole === 'ar';
        const isHoaUser = userActiveRole === 'hoa user' || userActiveRole === 'hoa_user' || userActiveRole === 'hoa';
        const isHoaOrApApprover =
            userActiveRole === 'hoa approver' ||
            userActiveRole === 'hoa_approver' ||
            userActiveRole === 'ap approver' ||
            userActiveRole === 'ap_approver';

        const isViewingInvoice =
            currentPath === '/invoices' &&
            (Boolean(location.state?.viewInvoice) || (invoiceSection === 2 && Boolean(navigationOrigin)));

        const isApUser =
            !isHoaUser &&
            !isArUser &&
            (userActiveRole.includes('ap user') ||
                userActiveRole === 'coder' ||
                (userActiveRole.includes('ap') && !userActiveRole.includes('approver')));

        // Coding is under Invoices now; redirect /coding to /invoices
        if (currentPath === '/coding' || currentPath.startsWith('/coding/')) {
            return <Navigate to="/invoices" replace />;
        }
        // AR User can only access Dashboard (and viewing an invoice opened from Dashboard)
        if (isArUser) {
            if (currentPath !== '/dashboard' && !isViewingInvoice) {
                return <Navigate to="/dashboard" replace />;
            }
        }

        // HOA User can only access Dashboard and Invoices
        if (isHoaUser) {
            if (currentPath !== '/dashboard' && currentPath !== '/invoices') {
                return <Navigate to="/invoices" replace />;
            }
        }

        // HOA Approver and AP Approver can only access Dashboard and Approvals (and viewing an invoice opened from them)
        if (isHoaOrApApprover) {
            if (currentPath !== '/dashboard' && currentPath !== '/approvals' && !isViewingInvoice) {
                return <Navigate to="/approvals" replace />;
            }
        }

        // Do not allow admin to access approvals or invoices list route directly (allow viewing an invoice opened from Dashboard)
        if (userActiveRole === 'admin' && (currentPath.startsWith('/approvals') || (currentPath.startsWith('/invoices') && !isViewingInvoice))) {
            return <Navigate to="/dashboard" replace />;
        }

        // Specific block: non-finance approvers cannot see dashboard
        if (!isHoaOrApApprover && currentPath === '/dashboard' && userActiveRole.includes('approver') && userDept === 'non-finance') {
            return <Navigate to="/invoices" replace />;
        }

        // Do not allow HOA user or HOA approver to access master-data or settings route
        if ((currentPath.startsWith('/master-data') || currentPath.startsWith('/settings')) && userActiveRole.includes('hoa')) {
            return <Navigate to="/invoices" replace />;
        }

        // Do not allow AP user to access settings route
        if (currentPath.startsWith('/settings') && isApUser) {
            return <Navigate to="/invoices" replace />;
        }
        
        // Find if this path requires specific roles
        const navItem = navigation.find(nav => 
            currentPath === nav.path || (nav.path !== '/' && currentPath.startsWith(nav.path))
        );
        
        if (navItem) {
            const allowedRoles = navItem.roles || [];
            let hasAccess = allowedRoles.some(r => 
                r.toLowerCase() === 'all' || r.toLowerCase() === userActiveRole
            );

            if ((navItem.path === '/master-data' || navItem.path === '/settings') && userActiveRole.includes('hoa')) {
                hasAccess = false;
            } else if (navItem.path === '/settings' && isApUser) {
                hasAccess = false;
            } else if ((navItem.path === '/master-data' || navItem.path === '/settings') && (userActiveRole === 'scanner' || userActiveRole === 'coder' || userActiveRole.includes('user'))) {
                hasAccess = true;
            }

            if (navItem.path === '/coding' && (userActiveRole.includes('ap user') || userActiveRole === 'coder' || (userActiveRole.includes('ap') && !userActiveRole.includes('approver')))) {
                hasAccess = true;
            }
            
            if (!hasAccess) {
                // If user doesn't have access, redirect to appropriate default route
                if (currentPath !== '/dashboard') {
                    if (userActiveRole.includes('approver') && userDept === 'non-finance') {
                        return <Navigate to="/invoices" replace />;
                    }
                    if (isApUser) {
                        return <Navigate to="/invoices" replace />;
                    }
                    return <Navigate to="/dashboard" replace />;
                }
            }
        }
    }

    return (
        <>
            <SessionTimeoutHandler />
            <Outlet />
        </>
    );
};

export default ProtectedRoute;

import React, { useEffect } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import useAdminStore from '../store/useAdminStore';
import SessionTimeoutHandler from './SessionTimeoutHandler';

const ProtectedRoute = () => {
    const token = useAuthStore((state) => state.token);
    const user = useAuthStore((state) => state.user);
    const activeRole = useAuthStore((state) => state.activeRole);
    const navigation = useAdminStore((state) => state.navigation);
    const fetchSettings = useAdminStore((state) => state.fetchSettings);
    const loading = useAdminStore((state) => state.loading);
    const location = useLocation();

    useEffect(() => {
        if (token && navigation.length === 0 && !loading) {
            fetchSettings();
        }
    }, [token, navigation.length, loading, fetchSettings]);

    if (!token) {
        return <Navigate to="/login" state={{ from: location }} replace />;
    }

    if (loading && navigation.length === 0) {
        return null;
    }

    // Role-based route protection
    // If navigation is loaded, check if current path is allowed for user role
    const currentPath = location.pathname;
    
    // Skip protection for main entry points or if navigation hasn't loaded yet
    if (navigation.length > 0 && currentPath !== '/select-entity') {
        // Use activeRole if available, otherwise fallback to first role from user.role string
        const userActiveRole = activeRole ? activeRole.toLowerCase().trim() : (user?.role?.split(',')[0]?.trim()?.toLowerCase() || '');
        const userDept = user?.department?.toLowerCase() || '';

        // AR User can only access Dashboard (and viewing an invoice opened from Dashboard)
        if (userActiveRole === 'ar user' || userActiveRole === 'ar_user' || userActiveRole === 'ar') {
            const isViewingInvoiceFromDashboard = currentPath === '/invoices' && Boolean(location.state?.viewInvoice);
            if (currentPath !== '/dashboard' && !isViewingInvoiceFromDashboard) {
                return <Navigate to="/dashboard" replace />;
            }
        }

        // Do not allow admin to access approvals route
        if (currentPath.startsWith('/approvals') && userActiveRole === 'admin') {
            return <Navigate to="/dashboard" replace />;
        }

        // Specific block: non-finance approvers cannot see dashboard
        if (currentPath === '/dashboard' && userActiveRole.includes('approver') && userDept === 'non-finance') {
            return <Navigate to="/invoices" replace />;
        }

        // Do not allow HOA user or HOA approver to access master-data or settings route
        if ((currentPath.startsWith('/master-data') || currentPath.startsWith('/settings')) && userActiveRole.includes('hoa')) {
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
                    if (userActiveRole.includes('ap user') || userActiveRole === 'coder' || (userActiveRole.includes('ap') && !userActiveRole.includes('approver'))) {
                        return <Navigate to="/coding" replace />;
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

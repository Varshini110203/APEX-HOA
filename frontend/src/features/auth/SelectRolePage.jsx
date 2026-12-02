import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import AuthLayout from '../../layout/AuthLayout';
import CustomButton from '../../shared/components/CustomButton';
import { useAuthStore } from '../../store/authStore';
import { getDefaultRouteForRole } from '../../utils/entityHelper';

const SelectRolePage = () => {
    const navigate = useNavigate();
    const user = useAuthStore((state) => state.user);
    const activeRole = useAuthStore((state) => state.activeRole);
    const setActiveRole = useAuthStore((state) => state.setActiveRole);

    const userRoles = useMemo(
        () => (user?.role ? user.role.split(',').map((r) => r.trim()).filter(Boolean) : []),
        [user?.role]
    );

    const [selectedRole, setSelectedRole] = useState(
        () => (activeRole && userRoles.includes(activeRole) ? activeRole : userRoles[0] || '')
    );

    useEffect(() => {
        if (userRoles.length <= 1) {
            const fallbackRole = userRoles[0] || activeRole || 'HOA USER';
            setActiveRole(fallbackRole);
            navigate(getDefaultRouteForRole(fallbackRole), { replace: true });
        } else if (!selectedRole || !userRoles.includes(selectedRole)) {
            setSelectedRole(userRoles[0]);
        }
    }, [userRoles, activeRole, selectedRole, setActiveRole, navigate]);

    const handleContinue = (e) => {
        e.preventDefault();
        if (!selectedRole) return;
        setActiveRole(selectedRole);
        navigate(getDefaultRouteForRole(selectedRole), { replace: true });
    };

    if (userRoles.length <= 1) {
        return null;
    }

    return (
        <AuthLayout title="Select Role">
            <form onSubmit={handleContinue} className="w-full space-y-5">
                <p className="text-sm text-gray-500 text-center -mt-3">
                    Choose the role you want to continue with for this session.
                </p>

                <div className="space-y-2.5">
                    {userRoles.map((role) => {
                        const isSelected = selectedRole === role;
                        return (
                            <button
                                key={role}
                                type="button"
                                onClick={() => setSelectedRole(role)}
                                className={`w-full flex items-center justify-between px-4 py-3 rounded-lg border text-left transition-all cursor-pointer ${isSelected
                                        ? 'border-[#24A1DD] bg-[#24A1DD]/5 text-[#1D71AB] shadow-sm'
                                        : 'border-gray-200 bg-white text-gray-700 hover:border-gray-300 hover:bg-gray-50'
                                    }`}
                            >
                                <span className="text-sm font-medium uppercase">{role}</span>
                                <span
                                    className={`w-4 h-4 rounded-full border flex items-center justify-center ${isSelected ? 'border-[#24A1DD]' : 'border-gray-300'
                                        }`}
                                >
                                    {isSelected && <span className="w-2 h-2 rounded-full bg-[#24A1DD]" />}
                                </span>
                            </button>
                        );
                    })}
                </div>

                <CustomButton type="submit" variant="primary" className="w-full">
                    Continue
                </CustomButton>
            </form>
        </AuthLayout>
    );
};

export default SelectRolePage;

import { masterDataService } from '../api/masterdataAPI';
import { useCommonStore } from '../store/common.store';
import { useInvoiceStore } from '../store/invoice.store';

/**
 * Resolves the default entity from an Entity Master list:
 * - If entity '201' exists in the list, returns it (e.g. '201 - Consolidated Analytics').
 * - Otherwise falls back to 'DEFAULT - Top Level'.
 */
export const resolveEntitySelection = (entityList = []) => {
    const match201 = entityList.find((e) => String(e.entity_id) === '201');
    if (match201) {
        const baseName =
            match201.entity_name === 'Default Entity' || match201.entity_name === 'Top Level'
                ? 'Top Level'
                : match201.entity_name || 'Consolidated Analytics';
        const entityId = String(match201.entity_id);
        return {
            entityId,
            entityName: baseName,
            displayName: `${entityId} - ${baseName}`,
            rawEntity: match201,
        };
    }

    const matchDefault = entityList.find(
        (e) =>
            String(e.entity_id).toUpperCase() === 'DEFAULT' ||
            e.entity_name === 'Default Entity' ||
            e.entity_name === 'Top Level'
    );
    const entityId = matchDefault ? String(matchDefault.entity_id) : 'DEFAULT';
    const entityName = 'Top Level';
    const rawEntity = matchDefault
        ? { ...matchDefault, entity_name: entityName }
        : { entity_id: entityId, entity_name: entityName, id: 0 };

    return {
        entityId,
        entityName,
        displayName: `${entityId} - ${entityName}`,
        rawEntity,
    };
};

export const applyEntitySelection = ({ entityId, displayName, rawEntity }) => {
    useCommonStore.getState().setEntity(entityId);
    sessionStorage.setItem('selected_entity', entityId);
    sessionStorage.setItem('selected_entity_name', displayName);
    useInvoiceStore.getState().setEntityMaster(rawEntity);
};

/**
 * Fetches Entity Master and selects entity '201' if present,
 * otherwise defaults to 'DEFAULT - Top Level'.
 */
export const applyDefaultEntityFromMaster = async () => {
    let list = [];
    try {
        const response = await masterDataService.getEntityMasterData({ page: 1, page_size: 1000 });
        list = response?.data || [];
    } catch (err) {
        console.error('Failed to fetch entity master on login:', err);
    }
    const resolved = resolveEntitySelection(list);
    applyEntitySelection(resolved);
    return resolved;
};

/**
 * If the user is currently on DEFAULT (before initial sync) and Entity Master
 * now contains '201', automatically switch to '201'.
 */
export const syncEntitySelectionIfDefault = (entityList = []) => {
    const currentEntity = sessionStorage.getItem('selected_entity');
    if (currentEntity && String(currentEntity).toUpperCase() !== 'DEFAULT') {
        return;
    }
    const has201 = entityList.some((e) => String(e.entity_id) === '201');
    if (has201) {
        applyEntitySelection(resolveEntitySelection(entityList));
    }
};

export const getDefaultRouteForRole = (activeRole = '') => {
    const roleForRouting = activeRole.toLowerCase();
    if (
        roleForRouting.includes('ap user') ||
        roleForRouting === 'coder' ||
        (roleForRouting.includes('ap') && !roleForRouting.includes('approver'))
    ) {
        return '/coding';
    }
    if (roleForRouting === 'scanner') {
        return '/invoices';
    }
    if (roleForRouting.includes('approver')) {
        return '/approvals';
    }
    if (roleForRouting.includes('user')) {
        return '/invoices';
    }
    return '/dashboard';
};


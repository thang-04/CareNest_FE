import { useContext, useMemo } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useAsync } from '@/hooks/useAsync';
import { PageReadOnlyContext } from '@/contexts/PageReadOnlyContext';
import { byId } from '@/utils/menu-planning/menuCalculations';
import { canManageMenuData } from '@/utils/menu-planning/menuPlanningPermissions';
import { hasBePermission } from '@/utils/bePermissions';
import { PERMISSIONS } from '@/models/bePermissions';
import {
  catalogUsesApi,
  getAllergyContext,
  getAllergyMenuById,
  getAllergyMenus,
  getCatalogLookups,
  getDishById,
  getDishes,
  getFoodById,
  getActiveSuppliers,
  getFoods,
  getMenuAccess,
  getMenuCatalog,
  getMenuPlans,
  getNutritionSetups,
  getReferenceDishes,
  getSampleMenuById,
  getSampleMenus,
  getWeeklyMenuById,
  getWeeklyMenus,
} from '@/services/menu-planning/menuPlanningService';

/** List hook: reloads when filters change and when the mock backend changes. */
const listHook = (loader) =>
  function useList(filters) {
    const { user } = useAuth();
    const key = JSON.stringify(filters || {});
    const { data, loading, error, reload } = useAsync(() => loader(filters || {}, user), [key, user?.id], { refreshOnDataChange: true });
    return { items: data || [], loading, error, reload };
  };

/** Detail hook: live=false on forms so background refreshes never reset what the user typed. */
const itemHook = (loader) =>
  function useItem(id, { live = true } = {}) {
    const { user } = useAuth();
    const { data, loading, error, reload } = useAsync(() => loader(id, user), [id, user?.id], { refreshOnDataChange: live, enabled: !!id });
    return { item: data, loading: !!id && loading, error, reload };
  };

export const useFoods = listHook(getFoods);
export const useFood = itemHook(getFoodById);
export const useActiveSuppliers = listHook((_, user) => getActiveSuppliers(user));
export const useDishes = listHook(getDishes);
export const useDish = itemHook(getDishById);
export const useReferenceDishes = listHook(getReferenceDishes);
export function useNutritionSetups({ schoolYearId } = {}) {
  const { user } = useAuth();
  const { data, loading, error, reload } = useAsync(() => getNutritionSetups(user, schoolYearId), [schoolYearId, user?.id], {
    refreshOnDataChange: true,
    enabled: !catalogUsesApi() || !!schoolYearId,
  });
  return { items: data || [], loading, error, reload };
}
export const useSampleMenus = listHook(getSampleMenus);
export const useSampleMenu = itemHook(getSampleMenuById);
export const useAllergyMenus = listHook(getAllergyMenus);
export const useAllergyMenu = itemHook(getAllergyMenuById);
export const useWeeklyMenus = listHook(getWeeklyMenus);
export const useWeeklyMenu = itemHook(getWeeklyMenuById);
export const useMenuPlans = listHook(getMenuPlans);

/** Whether the signed-in user may change menu data (VP with shared school-service assignment). */
export function useMenuAccess({ enabled = true } = {}) {
  const { user } = useAuth();
  const { data, loading } = useAsync(() => getMenuAccess(user), [user?.id], { enabled });
  return { loading, sharedService: !!data?.sharedService, canManage: canManageMenuData(user, data) };
}

/**
 * Quyền sửa danh mục thực phẩm, món. Danh mục dùng BE ⇒ theo mã quyền NUTRITION_MANAGE của /accounts/me;
 * `softDelete`: BE không xóa cứng, nút xóa thành chuyển Ngừng sử dụng.
 * Màn đang ở chế độ chỉ xem (PHT chưa được giao mảng, AreaGate) thì không sửa dù có mã quyền.
 */
export function useCatalogAccess() {
  const { user } = useAuth();
  const pageReadOnly = !!useContext(PageReadOnlyContext)?.readOnly;
  const usesApi = catalogUsesApi();
  // Danh mục dùng BE thì quyền lấy từ /accounts/me ⇒ không gọi quyền thực đơn của bản demo
  const menu = useMenuAccess({ enabled: !usesApi });
  if (!usesApi) {
    const canManage = menu.canManage && !pageReadOnly;
    return { ...menu, canManage, softDelete: false, canConfigureMeals: canManage };
  }
  // BE chưa có "hay dùng": dấu tim chỉ lưu ở trình duyệt, nên ai xem danh mục cũng đánh dấu riêng cho mình được
  return {
    loading: false,
    softDelete: true,
    personalFavorite: true,
    canManage: !pageReadOnly && hasBePermission(user, PERMISSIONS.NUTRITION_MANAGE),
    // Bữa, chuẩn, giá theo nhóm tuổi: mã riêng của HT (NUT-17); PHT có NUTRITION_MANAGE vẫn chỉ xem
    canConfigureMeals: !pageReadOnly && hasBePermission(user, PERMISSIONS.MEAL_CONFIG_MANAGE),
  };
}

const catalogHook = (loader) =>
  function useCatalog({ live = true } = {}) {
    const { user } = useAuth();
    const { data, loading, error, reload } = useAsync(() => loader(user), [user?.id], { refreshOnDataChange: live });
    const catalog = useMemo(() => {
      const c = data || { foods: [], dishes: [], menus: [], allergyMenus: [], mealPrices: [], nutritionSetups: [], norms: {} };
      return { ...c, foodById: byId(c.foods), dishById: byId(c.dishes), menuById: byId(c.menus) };
    }, [data]);
    return { catalog, loading, error, reload };
  };

/** Foods, dishes, menus and prices with lookup maps, for live nutrition / allergen calculations. */
export const useMenuCatalog = catalogHook(getMenuCatalog);
/** Như useMenuCatalog cho màn thực phẩm, món: thực phẩm cùng nguồn với danh mục (BE khi đã nối). */
export const useCatalogLookups = catalogHook(getCatalogLookups);

/** Allergens recorded for children of an age group (counts and classes only). */
export function useAllergyContext(ageGroupId) {
  const { user } = useAuth();
  const { data, loading } = useAsync(() => getAllergyContext(ageGroupId, user), [ageGroupId, user?.id], { refreshOnDataChange: true });
  return { rows: data || [], loading };
}

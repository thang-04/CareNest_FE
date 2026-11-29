import { Link } from 'react-router-dom';
import { Modal } from '@/components/ui/Modal';
import { ErrorState, LoadingState } from '@/components/ui/States';
import { InfoGrid } from '@/components/menu-planning/InfoGrid';
import { NutrientTable } from '@/components/menu-planning/NutrientTable';
import { foodInfoItems } from '@/components/menu-planning/FoodInfoItems';
import { useFood } from '@/hooks/menu-planning/useMenuPlanning';
import { hasNutrition, hasOrigin } from '@/utils/menu-planning/menuCalculations';
import { FOOD_ORIGIN_LABELS } from '@/models/menu-planning/menuPlanningConstants';
import { Button } from '@/components';

/**
 * Xem nhanh một thực phẩm khi cân đối khẩu phần: thông tin chung và thành phần dinh dưỡng trong 100 g/ml ăn được,
 * cùng nội dung tab "Thông tin & dinh dưỡng" của trang chi tiết thực phẩm. Chỉ xem; sửa ở trang thực phẩm.
 */
export function FoodInfoModal({ foodId, fallbackName, onClose }) {
  const { item: food, loading, error, reload } = useFood(foodId);

  return (
    <Modal
      open
      size="lg"
      title={food?.name || fallbackName || 'Thông tin thực phẩm'}
      onClose={onClose}
      footer={
        <>
          {food && (
            <Link className="btn" to={`/menu/foods/${food.id}`}>
              Mở trang thực phẩm
            </Link>
          )}
          <Button variant="primary" onClick={onClose}>
            Đóng
          </Button>
        </>
      }
    >
      {loading ? (
        <LoadingState />
      ) : error || !food ? (
        <ErrorState error={error} onRetry={reload} />
      ) : (
        <div className="td-sections">
          <InfoGrid items={foodInfoItems(food)} />
          <div>
            <p className="text-sm muted mb-8">Thành phần dinh dưỡng trong 100 {food.unit} ăn được</p>
            <NutrientTable
              values={food.nutrition}
              originNote={
                hasNutrition(food) &&
                hasOrigin(food) &&
                `Đạm, béo tính vào phần ${FOOD_ORIGIN_LABELS[food.origin].toLowerCase()} khi cân đối khẩu phần.`
              }
              source={food.nutrientSource || 'chưa ghi'}
            />
          </div>
        </div>
      )}
    </Modal>
  );
}
